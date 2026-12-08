import React, { useRef, useState } from 'react';
import { Check, Image as ImageIcon, Link2, Upload } from 'lucide-react';

interface PresetOption {
  id: string;
  label: string;
  url: string;
}

interface ImagePickerFieldProps {
  label: string;
  value: string;
  onChange: (url: string) => void;
  presets: PresetOption[];
  folder: 'logos' | 'products' | 'banners';
  aspect?: 'square' | 'landscape';
  helperText?: string;
}

async function compressImageFile(file: File, maxSide: number): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Arquivo de imagem inválido.'));
    el.src = dataUrl;
  });

  const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
  const targetW = Math.max(1, Math.round(img.width * scale));
  const targetH = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return canvas.toDataURL('image/jpeg', 0.84);
}

export const ImagePickerField: React.FC<ImagePickerFieldProps> = ({
  label,
  value,
  onChange,
  presets,
  folder,
  aspect = 'square',
  helperText,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const maxSide = folder === 'logos' ? 512 : folder === 'banners' ? 1200 : 800;
      const compressed = await compressImageFile(file, maxSide);
      const res = await fetch('/api/upload-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl: compressed, folder }),
      });
      const json = await res.json();
      if (!res.ok || !json.url) {
        throw new Error(json.error || 'Erro ao enviar imagem.');
      }
      onChange(json.url);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar imagem.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-emerald-600" /> {label}
          </p>
          {helperText && <p className="text-[11px] text-slate-500 mt-0.5">{helperText}</p>}
        </div>

        <label className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90">
          <Upload className="w-3.5 h-3.5" />
          {uploading ? 'Enviando...' : 'Enviar Foto / Arquivo'}
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFileChange}
            disabled={uploading}
            className="hidden"
          />
        </label>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 items-start">
        <div
          className={`shrink-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden flex items-center justify-center ${
            aspect === 'square' ? 'w-20 h-20' : 'w-28 h-20'
          }`}
        >
          {value ? (
            <img
              src={value}
              alt={label}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <ImageIcon className="w-6 h-6 text-slate-300" />
          )}
        </div>

        <div className="flex-1 w-full space-y-2">
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {presets.map((preset) => {
              const selected = value === preset.url;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChange(preset.url)}
                  title={preset.label}
                  className={`relative rounded-lg overflow-hidden border-2 transition text-left ${
                    selected
                      ? 'border-emerald-600 ring-2 ring-emerald-500/30'
                      : 'border-slate-200 dark:border-slate-700 opacity-85 hover:opacity-100'
                  }`}
                >
                  <img
                    src={preset.url}
                    alt={preset.label}
                    referrerPolicy="no-referrer"
                    className={`w-full object-cover ${aspect === 'square' ? 'h-12' : 'h-11'}`}
                  />
                  <span className="block px-1 py-0.5 text-[10px] font-medium truncate bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300">
                    {preset.label}
                  </span>
                  {selected && (
                    <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                      <Check className="w-2.5 h-2.5" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="relative">
            <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              maxLength={490}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder="Ou cole a URL pública da imagem (https://...)"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
            />
          </div>
          {error && <p className="text-[11px] text-red-600 font-medium">{error}</p>}
        </div>
      </div>
    </div>
  );
};
