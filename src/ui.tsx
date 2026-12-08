import React from 'react';

export function FileCard({ children, lang, dir }: { children: React.ReactNode; lang?: string; dir?: string }) {
    return <div className="file-card ln-filecard" lang={lang} dir={dir}>{children}</div>;
}

export function FileButton({ children, onClick, variant, compact }: { children: React.ReactNode; onClick?: () => void; variant?: string; compact?: boolean }) {
    return <button type="button" className={`ln-btn ln-btn-${variant || 'primary'}${compact ? ' ln-btn-c' : ''}`} onClick={onClick}>{children}</button>;
}

export function TextField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
    return <label className="ln-field"><span className="ln-field-lbl">{label}</span><input className="ln-field-in" value={value} onChange={e => onChange(e.target.value)} /></label>;
}
