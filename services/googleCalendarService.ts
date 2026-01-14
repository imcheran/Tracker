import { Task, Priority } from '../types';
import { addMinutes, format, parseISO, addDays, isSameDay, isBefore } from 'date-fns';

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

// Helper to convert Task to Google Calendar Event Resource
const taskToGoogleEvent = (task: Task) => {
  const startDateTime = task.dueDate ? new Date(task.dueDate) : new Date();
  
  // Default duration 1 hour if not specified, otherwise use endDate or duration
  let endDateTime = task.endDate 
    ? new Date(task.endDate) 
    : addMinutes(startDateTime, task.duration || 60);

  // Safety check: End time should not be before start time
  if (isBefore(endDateTime, startDateTime)) {
      endDateTime = addMinutes(startDateTime, 60);
  }

  const resource: any = {
    summary: task.title,
    description: task.description || '',
  };

  if (task.isAllDay) {
    // Google Calendar requires YYYY-MM-DD for all-day events
    resource.start = { date: format(startDateTime, 'yyyy-MM-dd') };
    
    // Google Calendar end date is EXCLUSIVE for all-day events.
    // e.g. A 1-day event on 2023-10-27 must have start='2023-10-27' and end='2023-10-28'.
    let endDateForGCal = endDateTime;
    
    // If endDate is same as startDate (common for single day tasks), add 1 day
    if (isSameDay(startDateTime, endDateForGCal)) {
        endDateForGCal = addDays(startDateTime, 1);
    }
    
    resource.end = { date: format(endDateForGCal, 'yyyy-MM-dd') };
  } else {
    // Specific time events use ISO strings
    resource.start = { dateTime: startDateTime.toISOString() };
    resource.end = { dateTime: endDateTime.toISOString() };
  }

  // Map priority to colorId (1-11 available in GCal)
  // 11: Red (High), 5: Yellow (Medium), 9: Blue (Low)
  if (task.priority === Priority.High) resource.colorId = '11';
  else if (task.priority === Priority.Medium) resource.colorId = '5';
  else if (task.priority === Priority.Low) resource.colorId = '9';

  return resource;
};

// Helper to convert Google Calendar Event to Task
const googleEventToTask = (event: any): Task => {
  const isAllDay = !!event.start.date;
  // Parse dates. Note: start.date is YYYY-MM-DD.
  const startDate = isAllDay ? parseISO(event.start.date) : parseISO(event.start.dateTime);
  
  let endDate: Date;
  if (isAllDay) {
      // For GCal, end date is exclusive. 
      // e.g. end='2023-10-28' means the event ends at the START of that day.
      // For our app, we usually want endDate to be inclusive or match visual expectation.
      // But preserving exact dates is safer.
      endDate = parseISO(event.end.date);
      // Optional: Subtract 1 day for internal logic if your app treats end date inclusively
      // endDate = subDays(parseISO(event.end.date), 1);
  } else {
      endDate = parseISO(event.end.dateTime);
  }
  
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
    console.log("Creating GCal Event:", body);
    
    const response = await fetch(CALENDAR_API_BASE, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
        const err = await response.json();
        console.error("GCal Create Error Response:", err);
        throw new Error("Failed to create event");
    }
    
    const data = await response.json();
    console.log("GCal Event Created:", data);
    return data; 
  } catch (error) {
    console.error("GCal Create Error:", error);
    return null;
  }
};

export const updateCalendarEvent = async (token: string, task: Task) => {
  if (!task.externalId) return null;

  try {
    const body = taskToGoogleEvent(task);
    console.log("Updating GCal Event:", task.externalId, body);

    const response = await fetch(`${CALENDAR_API_BASE}/${task.externalId}`, {
      method: 'PATCH', // PATCH updates only changed fields
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
        const err = await response.json();
        console.error("GCal Update Error Response:", err);
        throw new Error("Failed to update event");
    }
    
    const data = await response.json();
    console.log("GCal Event Updated:", data);
    return data;
  } catch (error) {
    console.error("GCal Update Error:", error);
    return null;
  }
};

export const deleteCalendarEvent = async (token: string, externalId: string) => {
  try {
    console.log("Deleting GCal Event:", externalId);
    const response = await fetch(`${CALENDAR_API_BASE}/${externalId}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    if (!response.ok && response.status !== 410) { // 410 means already deleted
        throw new Error("Failed to delete event");
    }
    console.log("GCal Event Deleted");
    return true;
  } catch (error) {
    console.error("GCal Delete Error:", error);
    return false;
  }
};