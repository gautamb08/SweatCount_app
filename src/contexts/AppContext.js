import React, { createContext, useContext, useState } from 'react';

const AppContext = createContext();

export const useAppContext = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
};

export const AppProvider = ({ children }) => {
  const [shouldRefresh, setShouldRefresh] = useState(false);

  const triggerRefresh = () => {
    setShouldRefresh(true);
    setTimeout(() => setShouldRefresh(false), 1000); // Reset after a short delay
  };

  return (
    <AppContext.Provider value={{ shouldRefresh, triggerRefresh }}>
      {children}
    </AppContext.Provider>
  );
};
