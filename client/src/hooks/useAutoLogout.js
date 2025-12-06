import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

export const useAutoLogout = (timeoutMs = 3600000) => { // Default: 3600000ms = 1 Hour
  const navigate = useNavigate();

  useEffect(() => {
    // 1. Define the checker function
    const checkActivity = () => {
      const storedUser = localStorage.getItem('user');
      if (!storedUser) return; // Not logged in, nothing to do

      const userObj = JSON.parse(storedUser);
      const now = Date.now();
      
      // If 'lastActivity' doesn't exist, set it to now
      if (!userObj.lastActivity) {
        userObj.lastActivity = now;
        localStorage.setItem('user', JSON.stringify(userObj));
        return;
      }

      // 2. Check if expired
      if (now - userObj.lastActivity > timeoutMs) {
        console.log("Session expired due to inactivity");
        localStorage.removeItem('user'); // Clear data
        navigate('/'); // Kick to login
        window.location.reload(); // Force refresh to clear state
      }
    };

    // 3. Define the "I am working" function
    const updateActivity = () => {
      const storedUser = localStorage.getItem('user');
      if (!storedUser) return;

      const userObj = JSON.parse(storedUser);
      // Only update if it's been more than 5 seconds (to save performance)
      if (Date.now() - userObj.lastActivity > 5000) {
        userObj.lastActivity = Date.now();
        localStorage.setItem('user', JSON.stringify(userObj));
      }
    };

    // 4. Listen for user events (Mouse move, Click, Keyboard)
    const events = ['click', 'mousemove', 'keypress', 'scroll', 'touchstart'];
    
    events.forEach(event => window.addEventListener(event, updateActivity));
    
    // 5. Check for expiry every 1 minute (interval)
    const intervalId = setInterval(checkActivity, 60000); // Check every 60s

    // Cleanup when app closes
    return () => {
      events.forEach(event => window.removeEventListener(event, updateActivity));
      clearInterval(intervalId);
    };
  }, [navigate, timeoutMs]);
};
