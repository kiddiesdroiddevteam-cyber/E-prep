import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded';
import LightModeRoundedIcon from '@mui/icons-material/LightModeRounded';
import { useTheme } from '@/contexts/ThemeContext';

const ThemeToggle = () => {
  const { theme, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      className={`app-theme-toggle${theme === 'dark' ? ' is-dark' : ''}`}
      onClick={toggleTheme}
      role="switch"
      aria-label="Dark mode"
      aria-checked={theme === 'dark'}
      title={`Turn ${theme === 'dark' ? 'off' : 'on'} dark mode`}
    >
      <span className="app-theme-toggle-icon" aria-hidden="true">
        {theme === 'dark' ? <DarkModeRoundedIcon sx={{ fontSize: 16 }} /> : <LightModeRoundedIcon sx={{ fontSize: 16 }} />}
      </span>
      <span className="app-theme-toggle-thumb" aria-hidden="true" />
    </button>
  );
};

export default ThemeToggle;
