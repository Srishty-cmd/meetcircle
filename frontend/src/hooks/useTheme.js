import { useEffect, useState } from "react";

// Dark mode toggle that remembers the choice and sets the body class used by the CSS.
export default function useTheme() {
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem("theme") === "dark");

  useEffect(() => {
    document.body.classList.toggle("dark-mode", darkMode);
    localStorage.setItem("theme", darkMode ? "dark" : "light");
  }, [darkMode]);

  return [darkMode, () => setDarkMode((d) => !d)];
}
