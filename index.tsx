
import React from 'react';
import ReactDOM from 'react-dom/client';
import { getAppConfigIssues } from './appConfig';
import GlobalErrorScreen from './components/GlobalErrorScreen';
import './App.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Could not find root element to mount to');

const root = ReactDOM.createRoot(rootElement);
const issues = getAppConfigIssues(import.meta.env);

function renderStartupMessage(title: string, message: string, canReload = false) {
  root.render(
    <GlobalErrorScreen
      title={title}
      message={message}
      primaryActionLabel={canReload ? 'Refresh page' : undefined}
      onPrimaryAction={canReload ? () => window.location.reload() : undefined}
    />,
  );
}

if (issues.length > 0) {
  console.error('App configuration is incomplete:', issues);
  renderStartupMessage('iWanPass is temporarily unavailable', 'We can’t open your study space right now. Please try again later.');
} else {
  import('./App')
    .then(({ default: App }) => root.render(<React.StrictMode><App /></React.StrictMode>))
    .catch((error) => {
      console.error('App failed to start:', error);
      renderStartupMessage('We couldn’t open iWanPass', 'The app did not finish loading. Refresh the page to try again.', true);
    });
}
