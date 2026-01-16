
import React from 'react';
import { 
  X, User, Settings, LogOut, Plus, Shield, 
  Cloud, ChevronRight, Mail, HardDrive
} from 'lucide-react';

interface ProfileMenuProps {
  user: any;
  onClose: () => void;
  onLogout: () => void;
  onSettings: () => void;
}

const ProfileMenu: React.FC<ProfileMenuProps> = ({ user, onClose, onLogout, onSettings }) => {
  return (
    <div 
        className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={onClose}
    >
        <div 
            className="w-full max-w-[360px] bg-white dark:bg-slate-900 rounded-[28px] overflow-hidden shadow-2xl animate-in scale-in duration-200"
            onClick={e => e.stopPropagation()}
        >
            {/* Header / Primary Account - inspired by selected_account_view.xml */}
            <div className="p-4 flex flex-col items-center">
                <div className="w-full flex justify-end">
                    <button onClick={onClose} className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                        <X size={20} />
                    </button>
                </div>

                <div className="w-20 h-20 rounded-full border-[3px] border-slate-100 dark:border-slate-800 mb-4 overflow-hidden shadow-sm">
                    {user?.photoURL ? (
                        <img src={user.photoURL} alt="User" className="w-full h-full object-cover" />
                    ) : (
                        <div className="w-full h-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center text-blue-600 dark:text-blue-300">
                            <User size={40} />
                        </div>
                    )}
                </div>

                <div className="text-center px-4">
                    <div className="text-lg font-bold text-slate-900 dark:text-white truncate max-w-[280px]">
                        {user?.displayName || 'Guest User'}
                    </div>
                    <div className="text-sm text-slate-500 dark:text-slate-400 truncate max-w-[280px] mb-4">
                        {user?.email || 'Sign in to sync your data'}
                    </div>
                    
                    <button className="px-6 py-2 border border-slate-200 dark:border-slate-700 rounded-full text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                        Manage your Google Account
                    </button>
                </div>
            </div>

            {/* Storage Card - inspired by og_bento_storage_card_container.xml */}
            <div className="px-4 py-2">
                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 flex flex-col gap-3 border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-3">
                        <HardDrive size={18} className="text-blue-500" />
                        <div className="flex-1">
                            <div className="text-xs font-bold text-slate-800 dark:text-slate-200">Storage</div>
                            <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full mt-1.5 overflow-hidden">
                                <div className="w-[15%] h-full bg-blue-500 rounded-full" />
                            </div>
                        </div>
                    </div>
                    <div className="text-[10px] font-medium text-slate-500 text-right">
                        2.1 GB of 15 GB used
                    </div>
                </div>
            </div>

            {/* Actions List - inspired by og_bento_account_management_content.xml */}
            <div className="p-2 space-y-1">
                <button 
                    onClick={onSettings}
                    className="w-full flex items-center gap-4 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-2xl text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors"
                >
                    <Plus size={20} className="text-slate-400" />
                    <span>Add another account</span>
                </button>
                <div className="h-px bg-slate-100 dark:bg-slate-800 mx-4 my-1" />
                <button 
                    onClick={onSettings}
                    className="w-full flex items-center gap-4 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-2xl text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors"
                >
                    <Shield size={20} className="text-slate-400" />
                    <span>Personal Safety</span>
                </button>
                <button 
                    onClick={onLogout}
                    className="w-full flex items-center gap-4 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-2xl text-sm font-medium text-red-600 transition-colors"
                >
                    <LogOut size={20} className="text-red-400" />
                    <span>Sign out of all accounts</span>
                </button>
            </div>

            {/* Policy Footer - inspired by og_bento_policy_footer.xml */}
            <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/30 flex justify-center gap-4">
                <button className="text-[10px] font-bold text-slate-500 uppercase hover:text-slate-800 transition-colors">Privacy Policy</button>
                <span className="text-slate-300">•</span>
                <button className="text-[10px] font-bold text-slate-500 uppercase hover:text-slate-800 transition-colors">Terms of Service</button>
            </div>
        </div>
    </div>
  );
};

export default ProfileMenu;
