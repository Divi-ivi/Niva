import { Camera } from 'lucide-react';
import { useRef } from 'react';
import { Avatar } from './Avatar';

export function PhotoUpload({
  src = '',
  name = '',
  uploading = false,
  onSelectFile,
}) {
  const inputRef = useRef(null);

  function handleChange(e) {
    const file = e.target.files?.[0];
    if (file && onSelectFile) {
      onSelectFile(file);
    }
    e.target.value = '';
  }

  return (
    <div className="photo-upload">
      <Avatar src={src} name={name} size={88} />
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={handleChange}
        aria-label="Upload profile photo"
      />
      <button
        type="button"
        className="photo-upload__btn"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        aria-label={uploading ? 'Uploading photo' : 'Change profile photo'}
        title="Upload profile photo"
      >
        <Camera size={20} strokeWidth={2} />
      </button>
    </div>
  );
}
