import { Task, Priority } from '../types';
import { addMinutes, format, parseISO } from 'date-fns';

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

// Helper to convert Task to Google Calendar Event Resource
const taskToGoogleEvent = (task: Task) => {
  const startDateTime = task.dueDate ? new Date(task.dueDate) : new Date();
  
  // Default duration 1 hour if not specified
  const endDateTime = task.endDate 
    ? new Date(task.endDate) 
    : addMinutes(startDateTime, task.duration || 60);

  const resource: any = {
    summary: task.title,
    description: task.description || '',
  };

  if (task.isAllDay) {
    // Google Calendar requires YYYY-MM-DD for all-day events
    resource.start = { date: format(startDateTime, 'yyyy-MM-dd') };
    resource.end = { date: format(endDateTime, 'yyyy-MM-dd') };
  } else {
    resource.start = { dateTime: startDateTime.toISOString() };
    resource.end = { dateTime: endDateTime.toISOString() };
  }

  // Optional: Map priority to colorId (1-11 available in GCal)
  // 11: Red (High), 5: Yellow (Medium), 9: Blue (Low)
  if (task.priority === Priority.High) resource.colorId = '11';
  else if (task.priority === Priority.Medium) resource.colorId = '5';
  else if (task.priority === Priority.Low) resource.colorId = '9';

  return resource;
};

// Helper to convert Google Calendar Event to Task
const googleEventToTask = (event: any): Task => {
  const isAllDay = !!event.start.date;
  const startDate = isAllDay ? parseISO(event.start.date) : parseISO(event.start.dateTime);
  const endDate = isAllDay ? parseISO(event.end.date) : parseISO(event.end.dateTime);
  
  // Calculate duration in minutes
  const duration = (endDate.getTime() - startDate.getTime()) / (1000 * 60);

  // Map Color ID to Priority (Rough mapping)
  let priority = Priority.None;
  if (event.colorId === '11') priority = Priority.High;
  else if (event.colorId === '5') priority = Priority.Medium;
  else if (event.colorId === '9') priority = Priority.Low;

  return {
    id: Date.now().toString() + Math.random().toString(36).substr(2, 9), // Generate temporary local ID
    title: event.summary || '(No Title)',
    description: event.description,
    isCompleted: false,
    priority: priority,
    listId: 'inbox', // Default to inbox
    tags: [],
    dueDate: startDate,
    endDate: endDate,
    duration: duration,
    isAllDay: isAllDay,
    subtasks: [],
    attachments: [],
    externalId: event.id,
    isNote: false
  };
};

export const fetchCalendarEvents = async (token: string, start: Date, end: Date): Promise<Task[]> => {
  try {
    const params = new URLSearchParams({
      timeMin: start.toISOString(),
      timeMax: end.toISOString(),
      singleEvents: 'true',
      orderBy: 'startTime',
    });

    const response = await fetch(`${CALENDAR_API_BASE}?${params.toString()}`, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      if (response.status === 401) throw new Error("Unauthorized");
      throw new Error("Failed to fetch events");
    }

    const data = await response.json();
    return (data.items || []).map(googleEventToTask);
  } catch (error) {
    console.error("GCal Fetch Error:", error);
    throw error;
  }
};

export const createCalendarEvent = async (token: string, task: Task) => {
  try {
    const body = taskToGoogleEvent(task);
    const response = await fetch(CALENDAR_API_BASE, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) throw new Error("Failed to create event");
    
    return await response.json(); // Returns the created event object (with ID)
  } catch (error) {
    console.error("GCal Create Error:", error);
    return null;
  }
};

export const updateCalendarEvent = async (token: string, task: Task) => {
  if (!task.externalId) return null;

  try {
    const body = taskToGoogleEvent(task);
    const response = await fetch(`${CALENDAR_API_BASE}/${task.externalId}`, {
      method: 'PATCH', // PATCH updates only changed fields
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) throw new Error("Failed to update event");
    return await response.json();
  } catch (error) {
    console.error("GCal Update Error:", error);
    return null;
  }
};

export const deleteCalendarEvent = async (token: string, externalId: string) => {
  try {
    const response = await fetch(`${CALENDAR_API_BASE}/${externalId}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    if (!response.ok) throw new Error("Failed to delete event");
    return true;
  } catch (error) {
    console.error("GCal Delete Error:", error);
    return false;
  }
};