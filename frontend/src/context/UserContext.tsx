import React, { createContext, useContext, useState, useEffect } from 'react';

export interface UserProfile {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: string; // 'Admin' | 'Employee' | 'Manager'
}

export const PRESET_USERS: UserProfile[] = [
  {
    id: 1,
    username: 'admin',
    email: 'supportpeoplehub@s4carlisle.com',
    full_name: 'S4C Support Admin',
    role: 'Admin',
  },
  {
    id: 206,
    username: '2131',
    email: 'patricknithyanp@s4carlisle.com',
    full_name: 'Patrick Nithyan',
    role: 'Employee',
  },
  {
    id: 22,
    username: '1994',
    email: 'revathin@s4carlisle.com',
    full_name: 'Revathi N',
    role: 'Employee',
  },
  {
    id: 59,
    username: '1449',
    email: 'Annf@s4carlisle.com',
    full_name: 'Ann Mary Francis',
    role: 'Manager',
  },
];

interface UserContextType {
  currentUser: UserProfile;
  isAdmin: boolean;
  switchUser: (user: UserProfile) => void;
  setUserRole: (role: string) => void;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export const UserProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile>(() => {
    // 1. Check URL query parameters (e.g., from Inkflow redirect)
    const params = new URLSearchParams(window.location.search);
    const emailParam = params.get('email');
    const roleParam = params.get('access_level') || params.get('role');
    const userParam = params.get('user');
    const nameParam = params.get('name');
    const uidParam = params.get('uid');

    if (emailParam) {
      const user: UserProfile = {
        id: uidParam ? parseInt(uidParam, 10) : 33,
        username: userParam || 'user',
        email: emailParam,
        full_name: nameParam || userParam || 'User',
        role: roleParam || 'Employee',
      };
      try {
        localStorage.setItem('crm_user', JSON.stringify(user));
      } catch {
        /* noop */
      }
      return user;
    }

    // 2. Check localStorage
    try {
      const saved = localStorage.getItem('crm_user');
      if (saved) {
        return JSON.parse(saved);
      }
    } catch {
      /* noop */
    }

    // 3. Default to S4C Support Admin
    return PRESET_USERS[0];
  });

  useEffect(() => {
    // If URL contained auth params, cleanly clean URL without reload
    const params = new URLSearchParams(window.location.search);
    if (params.get('email') || params.get('role')) {
      params.delete('uid');
      params.delete('user');
      params.delete('email');
      params.delete('name');
      params.delete('role');
      const cleanUrl = window.location.pathname + (params.toString() ? `?${params.toString()}` : '');
      window.history.replaceState({}, '', cleanUrl);
    }
  }, []);

  const switchUser = (user: UserProfile) => {
    setCurrentUser(user);
    try {
      localStorage.setItem('crm_user', JSON.stringify(user));
    } catch {
      /* noop */
    }
  };

  const setUserRole = (role: string) => {
    const updated = { ...currentUser, role };
    setCurrentUser(updated);
    try {
      localStorage.setItem('crm_user', JSON.stringify(updated));
    } catch {
      /* noop */
    }
  };

  const isAdmin = (currentUser.role || '').toLowerCase() === 'admin';

  return (
    <UserContext.Provider value={{ currentUser, isAdmin, switchUser, setUserRole }}>
      {children}
    </UserContext.Provider>
  );
};

export const useCurrentUser = (): UserContextType => {
  const ctx = useContext(UserContext);
  if (!ctx) {
    throw new Error('useCurrentUser must be used within a UserProvider');
  }
  return ctx;
};
