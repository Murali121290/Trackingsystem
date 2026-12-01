import React, { useState } from 'react';
import { X, Send, Loader2, AlertCircle, ImagePlus, Trash2 } from 'lucide-react';
import { createTicket } from '../api/client';
import { useCurrentUser } from '../context/UserContext';

interface NewTicketModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTicketCreated: () => void;
}

export const NewTicketModal: React.FC<NewTicketModalProps> = ({ isOpen, onClose, onTicketCreated }) => {
  const { currentUser } = useCurrentUser();
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [mailbox, setMailbox] = useState('inkflow');
  const [priority, setPriority] = useState('medium');
  const [imageFile, setImageFile] = useState<{
    filename: string;
    content_type: string;
    content_base64: string;
    previewUrl: string;
    size: number;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const MAX_IMAGE_BYTES = 100 * 1024;

  const compressImageToLimit = (file: File): Promise<{
    filename: string;
    content_type: string;
    content_base64: string;
    previewUrl: string;
    size: number;
  }> => {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = async () => {
        URL.revokeObjectURL(objectUrl);
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas not supported'));
          return;
        }

        const scaleSteps = [1, 0.75, 0.55, 0.4, 0.25];
        const qualitySteps = [0.85, 0.7, 0.55, 0.4, 0.28];
        const maxInitialDim = 1600;
        const baseScale = Math.min(1, maxInitialDim / Math.max(img.width, img.height));

        let bestBlob: Blob | null = null;
        for (const s of scaleSteps) {
          const w = Math.max(1, Math.round(img.width * baseScale * s));
          const h = Math.max(1, Math.round(img.height * baseScale * s));
          canvas.width = w;
          canvas.height = h;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);

          for (const q of qualitySteps) {
            const blob = await new Promise<Blob | null>((res) =>
              canvas.toBlob(res, 'image/jpeg', q)
            );
            if (!blob) continue;
            bestBlob = blob;
            if (blob.size <= MAX_IMAGE_BYTES) {
              const reader = new FileReader();
              reader.onload = () => {
                const dataUrl = reader.result as string;
                const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
                const baseName = file.name.replace(/\.[^.]+$/, '');
                resolve({
                  filename: `${baseName}.jpg`,
                  content_type: 'image/jpeg',
                  content_base64: base64,
                  previewUrl: dataUrl,
                  size: blob.size,
                });
              };
              reader.readAsDataURL(blob);
              return;
            }
          }
        }

        if (bestBlob && bestBlob.size <= MAX_IMAGE_BYTES) {
          const reader = new FileReader();
          reader.onload = () => {
            const dataUrl = reader.result as string;
            const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
            const baseName = file.name.replace(/\.[^.]+$/, '');
            resolve({
              filename: `${baseName}.jpg`,
              content_type: 'image/jpeg',
              content_base64: base64,
              previewUrl: dataUrl,
              size: bestBlob!.size,
            });
          };
          reader.readAsDataURL(bestBlob);
        } else {
          reject(new Error('Unable to compress image below 100 KB. Please choose a smaller image.'));
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Failed to load selected image.'));
      };
      img.src = objectUrl;
    });
  };

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    if (files.length > 1) {
      setError('Only 1 image is allowed per ticket.');
      e.target.value = '';
      return;
    }
    const file = files[0];
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, GIF, WEBP).');
      e.target.value = '';
      return;
    }

    e.target.value = '';
    setError(null);

    if (file.size <= MAX_IMAGE_BYTES) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        setImageFile({
          filename: file.name,
          content_type: file.type,
          content_base64: base64,
          previewUrl: dataUrl,
          size: file.size,
        });
      };
      reader.readAsDataURL(file);
      return;
    }

    try {
      const compressed = await compressImageToLimit(file);
      setImageFile(compressed);
    } catch (err: any) {
      setError(err?.message || 'Failed to compress image below 100 KB.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !body.trim()) {
      setError('Please provide both subject and description.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);

      await createTicket({
        sender_name: currentUser.full_name,
        sender_email: currentUser.email,
        subject: subject.trim(),
        body_text: body.trim(),
        mailbox,
        priority,
        attachments: imageFile
          ? [
              {
                filename: imageFile.filename,
                content_type: imageFile.content_type,
                content_base64: imageFile.content_base64,
              },
            ]
          : undefined,
      });

      setSubject('');
      setBody('');
      setImageFile(null);
      onTicketCreated();
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to submit support ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
      <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div>
            <h3 className="text-sm font-bold text-slate-800">Raise New Support Ticket</h3>
            <p className="text-[11px] text-slate-500">
              Submitting as: <strong className="text-slate-700">{currentUser.full_name}</strong> ({currentUser.email})
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 rounded-lg p-1 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Target Service</label>
              <select
                value={mailbox}
                onChange={(e) => setMailbox(e.target.value)}
                className="w-full text-xs py-2 px-3 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="inkflow">Ninja Inkflow Platform</option>
                <option value="peoplehub">S4C PeopleHub</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full text-xs py-2 px-3 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="low">Low (General Query)</option>
                <option value="medium">Medium (Standard Issue)</option>
                <option value="high">High (Blocking Work)</option>
                <option value="critical">Critical (System Down)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Issue Subject</label>
            <input
              type="text"
              placeholder="e.g. Cannot download final PDF or checkout chapter"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full text-xs py-2 px-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description / Details</label>
            <textarea
              rows={4}
              placeholder="Please describe what happened, steps to reproduce, or chapter code..."
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full text-xs p-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Attach Screenshot / Image{' '}
              <span className="font-normal text-slate-400">(Optional, max 1 image — auto-compressed to ≤ 100 KB)</span>
            </label>
            {!imageFile ? (
              <label className="flex items-center justify-center gap-2 w-full py-2.5 px-3 border border-dashed border-slate-300 rounded-lg text-xs text-slate-500 hover:border-blue-400 hover:bg-blue-50/40 cursor-pointer transition-colors">
                <ImagePlus className="w-4 h-4 text-blue-500" />
                <span>Click to upload 1 image (PNG, JPG, GIF, WEBP)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageSelect}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="flex items-center justify-between p-2 rounded-lg border border-slate-200 bg-slate-50">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={imageFile.previewUrl}
                    alt={imageFile.filename}
                    className="w-10 h-10 object-cover rounded border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-700 truncate">{imageFile.filename}</p>
                    <p className="text-[10px] text-slate-400">{Math.round(imageFile.size / 1024)} KB</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setImageFile(null)}
                  className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                  title="Remove image"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  Submit Ticket
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
