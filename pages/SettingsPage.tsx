import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import LockOutlineIcon from '@mui/icons-material/LockOutline';
import LogoutIcon from '@mui/icons-material/Logout';
import AccountCircleRoundedIcon from '@mui/icons-material/AccountCircleRounded';
import SchoolOutlinedIcon from '@mui/icons-material/SchoolOutlined';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import ThemeToggle from '@/components/ThemeToggle';
import { supabase } from '@/integrations/supabase/client';
import { authErrorMessage } from '@/services/authMessages';

const SettingsPage = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [draftName, setDraftName] = useState('');
  const [editedName, setEditedName] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      navigate({ to: '/auth' });
      return;
    }

  }, [user, navigate]);

  const openEditor = () => {
    setDraftName(editedName || user?.user_metadata?.full_name || '');
    setFormError('');
    setIsEditing(true);
  };

  const saveDetails = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || isSaving) return;

    const fullName = draftName.trim();
    if (!fullName) {
      setFormError('Enter your name to continue.');
      return;
    }

    setFormError('');
    setIsSaving(true);
    try {
      const { error: authError } = await supabase.auth.updateUser({
        data: { full_name: fullName },
      });
      if (authError) {
        setFormError(authErrorMessage(authError, 'updateProfile'));
        return;
      }

      setEditedName(fullName);
      setIsEditing(false);
      toast.success('Your name has been updated.');
    } catch {
      setFormError(authErrorMessage(null, 'updateProfile'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="ui-page settings-page flex flex-col">
      <main className="study-main settings-main flex flex-1 flex-col px-4 pb-8 pt-6 sm:px-7 lg:px-8 lg:pt-8">
        <div className="mx-auto w-full max-w-[1120px]">
          <header className="settings-heading">
            <div>
              <h1>Settings</h1>
              <p>Manage your profile and study preferences.</p>
            </div>
          </header>

          <div className="settings-layout">
            <section className="ui-panel settings-account-card" aria-labelledby="account-details-title">
              <div className="settings-profile-row">
                <div className="settings-account-avatar" aria-hidden="true"><AccountCircleRoundedIcon /></div>
                <div className="settings-account-info">
                  <p className="settings-card-heading">Account profile</p>
                  <h2 id="account-details-title">{editedName || user?.user_metadata?.full_name || 'Learner'}</h2>
                  <p className="settings-account-email">{user?.email}</p>
                </div>
                {!isEditing && <button type="button" onClick={openEditor} className="settings-edit-button">Edit name</button>}
              </div>
              {isEditing && (
                <form onSubmit={saveDetails} className="settings-edit-form" aria-label="Edit account name">
                  <div>
                    <label htmlFor="settings-full-name">Full name</label>
                    <input id="settings-full-name" name="fullName" type="text" autoComplete="name" required maxLength={120} value={draftName} onChange={event => setDraftName(event.target.value)} disabled={isSaving} />
                  </div>
                  {formError && <p role="alert" className="settings-form-error">{formError}</p>}
                  <div className="settings-edit-actions">
                    <button type="submit" disabled={isSaving} aria-busy={isSaving} className="settings-save-button">{isSaving ? 'Saving…' : 'Save name'}</button>
                    <button type="button" onClick={() => { setIsEditing(false); setFormError(''); }} disabled={isSaving} className="settings-cancel-button">Cancel</button>
                  </div>
                </form>
              )}
            </section>

            <section className="settings-access-section" aria-label="Account options">
              <div className="ui-panel settings-access-list">
                <Link to="/subscription" className="settings-access-link settings-access-link--exam">
                  <span className="settings-access-icon settings-access-icon--exam"><SchoolOutlinedIcon sx={{ fontSize: 19 }} /></span>
                  <span className="settings-access-copy"><span>Exam access</span><span>Manage your plans and access</span></span>
                  <ChevronRightIcon className="settings-access-chevron settings-access-chevron--exam" />
                </Link>
                <div className="settings-access-divider" />
                <Link to="/reset-password" className="settings-access-link settings-access-link--security">
                  <span className="settings-access-icon settings-access-icon--security"><LockOutlineIcon sx={{ fontSize: 18 }} /></span>
                  <span className="settings-access-copy"><span>Password and security</span><span>Update your account password</span></span>
                  <ChevronRightIcon className="settings-access-chevron settings-access-chevron--security" />
                </Link>
                <div className="settings-access-divider" />
                <div className="settings-appearance-row">
                  <span className="settings-access-copy"><span>Appearance</span><span>Choose light or dark mode</span></span>
                  <ThemeToggle />
                </div>
              </div>

              <button onClick={() => void signOut()} className="settings-logout">
                <span className="settings-logout-icon"><LogoutIcon sx={{ fontSize: 19 }} /></span>
                <span className="settings-access-copy"><span>Log out</span><span>Sign out of this account</span></span>
                <ChevronRightIcon className="settings-logout-chevron" />
              </button>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
};

export default SettingsPage;
