import React, { useEffect, useState } from 'react';
import { ImageOff, Loader2 } from 'lucide-react';
import { useTournament } from '../context/TournamentContext';
import { auth } from '../firebase';

interface AuthEvidenceImageProps {
  evidenceId: string;
  alt: string;
  className?: string;
}

export function AuthEvidenceImage({ evidenceId, alt, className = '' }: AuthEvidenceImageProps) {
  const { adminSessionToken } = useTournament();
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    async function fetchProtectedImage() {
      if (!evidenceId) {
        setLoading(false);
        setError('No screenshot uploaded.');
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const user = auth.currentUser;
        if (!user) {
          throw new Error('Sign in required to view private screenshots.');
        }
        const token = await user.getIdToken();
        const res = await fetch(`/api/evidence/${encodeURIComponent(evidenceId)}`, {
          headers: {
            Authorization: `Bearer ${token}`,
            ...(adminSessionToken ? { 'X-Admin-Session': adminSessionToken } : {}),
          },
        });
        if (!res.ok) {
          const payload = await res.json().catch(() => ({}));
          throw new Error((payload as { error?: string }).error || 'Access denied.');
        }
        const blob = await res.blob();
        createdUrl = URL.createObjectURL(blob);
        if (active) {
          setObjectUrl(createdUrl);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load screenshot.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void fetchProtectedImage();

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [evidenceId, adminSessionToken]);

  if (loading) {
    return (
      <div className={`flex items-center justify-center bg-[#0d0d0d] border border-[#D4AF37]/25 rounded-lg min-h-36 ${className}`}>
        <Loader2 className="w-5 h-5 text-[#D4AF37] animate-spin" />
      </div>
    );
  }

  if (error || !objectUrl) {
    return (
      <div className={`flex flex-col items-center justify-center gap-1.5 p-4 bg-[#0d0d0d] border border-[#D4AF37]/20 rounded-lg min-h-36 text-center ${className}`}>
        <ImageOff className="w-5 h-5 text-[#9C7925]" />
        <span className="text-xs text-[#B8B8B8]">{error || 'Screenshot unavailable'}</span>
      </div>
    );
  }

  return (
    <img
      src={objectUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      className={`rounded-lg border border-[#D4AF37]/30 object-contain bg-[#080808] ${className}`}
    />
  );
}

export async function compressImageFileToBase64(file: File, maxDimension = 1400): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
