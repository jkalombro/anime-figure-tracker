import React, { useState } from 'react';
import { useAuth } from '../../shared/context/AuthContext';
import { uploadImage } from '../../shared/services/cloudinary';
import { Camera, Check, User, LogOut, Palette, LayoutGrid, List } from 'lucide-react';
import { LoadingSpinner } from '../../shared/components/Loading';
import { DarkModeToggle } from '../../shared/hooks/useDarkMode';
import type { FigureDisplayMode } from '../../shared/services/userPreferences';

export function SettingsPage() {
  const { user, updateUserProfile, figureDisplay, setFigureDisplay } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [savingDisplay, setSavingDisplay] = useState(false);
  const [displayError, setDisplayError] = useState<string | null>(null);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await updateUserProfile({ displayName });
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    try {
      const url = await uploadImage(file);
      await updateUserProfile({ photoURL: url });
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleFigureDisplayChange = async (mode: FigureDisplayMode) => {
    if (mode === figureDisplay || savingDisplay) return;
    setSavingDisplay(true);
    setDisplayError(null);
    try {
      await setFigureDisplay(mode);
    } catch (error) {
      console.error('Failed to save figure display preference:', error);
      setDisplayError('Could not save display preference.');
    } finally {
      setSavingDisplay(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <header>
        <h2 className="text-lg font-black text-text-main uppercase tracking-tighter italic">Settings</h2>
        <p className="text-text-muted text-[10px] mt-1 uppercase tracking-widest font-bold">Identity Parameters</p>
      </header>

      <div className="surface-container space-y-8 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-accent-primary/5 rounded-full blur-3xl -z-10" />

        <div className="flex flex-col items-center gap-6">
          <div className="relative group">
            <div className="w-32 h-32 rounded-full overflow-hidden border-4 border-bg-surface shadow-2xl relative">
              {user?.photoURL ? (
                <img src={user.photoURL} alt={user.displayName || ''} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                <div className="w-full h-full bg-accent-primary/10 flex items-center justify-center">
                  <User className="w-12 h-12 text-accent-primary" />
                </div>
              )}
              {loading && (
                <div className="absolute inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center">
                  <LoadingSpinner variant="white" />
                </div>
              )}
            </div>
            
            <label className="absolute bottom-1 right-1 w-10 h-10 bg-accent-primary text-white rounded-full flex items-center justify-center cursor-pointer shadow-lg hover:bg-accent-soft transition-all active:scale-90 border-4 border-bg-surface">
              <Camera className="w-5 h-5" />
              <input type="file" className="hidden" accept="image/*" onChange={handleImageUpload} disabled={loading} />
            </label>
          </div>
          
          <div className="text-center">
            <h3 className="text-xl font-black text-text-main uppercase tracking-tight">{user?.displayName}</h3>
            <p className="text-xs text-text-muted mt-1 uppercase tracking-widest font-bold">Collector ID: {user?.uid.slice(0, 8)}...</p>
          </div>
        </div>

        <form onSubmit={handleUpdate} className="space-y-6">
          <div className="space-y-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted">Display Name</label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full h-14 bg-bg-surface border border-border-subtle rounded-2xl px-6 text-text-main focus:ring-1 focus:ring-accent-primary outline-none transition-all font-bold"
              placeholder="Your handle..."
              required
              autoComplete="off"
            />
          </div>

          <button
            disabled={loading || displayName === user?.displayName || !displayName.trim()}
            className="w-full h-16 bg-gradient-to-br from-accent-primary to-accent-soft text-white rounded-2xl font-black text-sm uppercase tracking-[0.2em] flex items-center justify-center gap-3 transition-all active:scale-95 shadow-xl shadow-accent-primary/20 disabled:opacity-50"
          >
            {loading ? <LoadingSpinner variant="white" /> : success ? <><Check className="w-5 h-5" /> Updated</> : 'Update Profile'}
          </button>
        </form>
      </div>

      <div className="p-8 border border-border-subtle rounded-[2rem] bg-bg-surface/40">
        <h4 className="text-xs font-black text-text-muted uppercase tracking-[0.2em] mb-4">Visual Preferences</h4>
        <div className="space-y-3">
          <div className="flex items-center justify-between p-4 bg-bg-card rounded-xl border border-border-subtle transition-all hover:border-accent-primary/30">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-accent-primary/10 flex items-center justify-center text-accent-primary">
                <Palette className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[10px] uppercase font-black text-text-muted mb-0.5">Interface Theme</p>
                <p className="text-sm font-bold text-text-main">Appearance Mode</p>
              </div>
            </div>
            <DarkModeToggle />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-bg-card rounded-xl border border-border-subtle transition-all hover:border-accent-primary/30">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-accent-primary/10 flex items-center justify-center text-accent-primary">
                {figureDisplay === 'card' ? <LayoutGrid className="w-5 h-5" /> : <List className="w-5 h-5" />}
              </div>
              <div>
                <p className="text-[10px] uppercase font-black text-text-muted mb-0.5">Collection View</p>
                <p className="text-sm font-bold text-text-main">Figure display</p>
              </div>
            </div>
            <div
              role="group"
              aria-label="Figure display"
              className="inline-flex p-1 bg-bg-surface border border-border-subtle rounded-xl shrink-0 self-start sm:self-auto"
            >
              <button
                type="button"
                onClick={() => handleFigureDisplayChange('card')}
                disabled={savingDisplay}
                aria-pressed={figureDisplay === 'card'}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold text-[11px] uppercase tracking-wider transition-all cursor-pointer disabled:opacity-60 ${
                  figureDisplay === 'card'
                    ? 'bg-accent-primary text-white shadow-sm'
                    : 'text-text-muted hover:text-text-main'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Cards
              </button>
              <button
                type="button"
                onClick={() => handleFigureDisplayChange('list')}
                disabled={savingDisplay}
                aria-pressed={figureDisplay === 'list'}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold text-[11px] uppercase tracking-wider transition-all cursor-pointer disabled:opacity-60 ${
                  figureDisplay === 'list'
                    ? 'bg-accent-primary text-white shadow-sm'
                    : 'text-text-muted hover:text-text-main'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                List
              </button>
            </div>
          </div>
          {displayError && (
            <p className="text-xs font-bold text-red-400 px-1">{displayError}</p>
          )}
        </div>
      </div>

      <div className="p-8 border border-border-subtle rounded-[2rem] bg-bg-surface/40">
        <h4 className="text-xs font-black text-text-muted uppercase tracking-[0.2em] mb-4">Account Metadata</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 bg-bg-card rounded-xl border border-border-subtle">
            <p className="text-[10px] uppercase font-black text-text-muted mb-1">Email Connection</p>
            <p className="text-sm font-bold text-text-main">{user?.email}</p>
          </div>
          <div className="p-4 bg-bg-card rounded-xl border border-border-subtle">
            <p className="text-[10px] uppercase font-black text-text-muted mb-1">Verification Status</p>
            <p className="text-sm font-bold text-accent-soft">{user?.emailVerified ? 'VERIFIED' : 'PENDING'}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
