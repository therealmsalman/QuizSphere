import { describe, it, expect, vi } from 'vitest';
import { storageService } from '../../src/services/storageService';

vi.mock('../../src/lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    storage: {
      from: vi.fn(() => ({
        upload: vi.fn().mockImplementation((path: string) => Promise.resolve({ data: { path }, error: null })),
        getPublicUrl: vi.fn().mockImplementation((path: string) => ({
          data: { publicUrl: `https://aequmgnmjtljnczelnei.supabase.co/storage/v1/object/public/quiz-assets/${path}` },
        })),
      })),
    },
  },
}));

describe('Stage 6: Storage Service & Safe Image Upload Policies', () => {
  describe('1. File Type and MIME Validation', () => {
    it('accepts valid image formats (PNG, JPEG, WebP, SVG, GIF)', () => {
      const validTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'image/gif'];

      validTypes.forEach((type) => {
        const file = new File(['fake-image-bytes'], 'diagram.png', { type });
        const res = storageService.validateImageFile(file);
        expect(res.isValid).toBe(true);
        expect(res.error).toBeUndefined();
      });
    });

    it('rejects forbidden and malicious file formats (EXE, HTML, PDF, JS)', () => {
      const forbiddenTypes = [
        'application/x-msdownload',
        'text/html',
        'application/pdf',
        'text/javascript',
        'application/octet-stream',
      ];

      forbiddenTypes.forEach((type) => {
        const file = new File(['executable-script'], 'payload.exe', { type });
        const res = storageService.validateImageFile(file);
        expect(res.isValid).toBe(false);
        expect(res.error).toContain('Unsupported file format');
      });
    });
  });

  describe('2. File Size Enforcement', () => {
    it('accepts files within the 5.0 MB boundary', () => {
      // 2 MB file
      const smallContent = new Uint8Array(2 * 1024 * 1024);
      const file = new File([smallContent], 'photo.jpg', { type: 'image/jpeg' });
      const res = storageService.validateImageFile(file);
      expect(res.isValid).toBe(true);
    });

    it('rejects files exceeding the 5.0 MB limit', () => {
      // 6 MB file
      const largeContent = new Uint8Array(6 * 1024 * 1024);
      const file = new File([largeContent], 'heavy-diagram.png', { type: 'image/png' });
      const res = storageService.validateImageFile(file);
      expect(res.isValid).toBe(false);
      expect(res.error).toContain('File is too large');
    });
  });

  describe('3. File Name Sanitization', () => {
    it('strips directory traversal paths and replaces unsafe characters', () => {
      const dangerousNames = [
        '../../etc/passwd.png',
        '..\\windows\\system32\\cmd.jpg',
        'my photo with spaces & <script>.png',
      ];

      dangerousNames.forEach((name) => {
        const clean = storageService.sanitizeFileName(name);
        expect(clean).not.toContain('..');
        expect(clean).not.toContain('/');
        expect(clean).not.toContain('\\');
        expect(clean).not.toContain('<');
        expect(clean).not.toContain('>');
        expect(clean).not.toContain(' ');
        expect(clean.endsWith('.png') || clean.endsWith('.jpg')).toBe(true);
      });
    });
  });

  describe('4. Mock / Offline Image Upload Handling', () => {
    it('successfully uploads an image in mock mode returning public URL metadata', async () => {
      const file = new File(['valid-pixel-data'], 'histology-slide.png', {
        type: 'image/png',
      });

      const uploadResult = await storageService.uploadQuizImage(file, 'usr-teach-001');

      expect(uploadResult).toBeDefined();
      expect(uploadResult.path).toContain('histology-slide.png');
      expect(uploadResult.publicUrl).toBeDefined();
      expect(uploadResult.mimeType).toBe('image/png');
    });

    it('throws when attempting to upload an invalid file format', async () => {
      const invalidFile = new File(['bad'], 'script.bat', { type: 'application/x-bat' });

      await expect(
        storageService.uploadQuizImage(invalidFile, 'usr-teach-001')
      ).rejects.toThrow('Unsupported file format');
    });
  });
});
