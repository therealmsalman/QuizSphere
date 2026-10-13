import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { StorageUploadResult } from '../types';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/svg+xml',
  'image/gif',
];

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface FileValidationResult {
  isValid: boolean;
  error?: string;
}

export const storageService = {
  /**
   * Validates file size and MIME type before transmission.
   */
  validateImageFile(file: File): FileValidationResult {
    if (!file) {
      return { isValid: false, error: 'No file provided.' };
    }

    if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type.toLowerCase())) {
      return {
        isValid: false,
        error: `Unsupported file format (${file.type}). Allowed: PNG, JPEG, WebP, SVG, GIF.`,
      };
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      return {
        isValid: false,
        error: `File is too large (${sizeMb} MB). Maximum permitted size is 5.0 MB.`,
      };
    }

    return { isValid: true };
  },

  /**
   * Cleans file names to prevent directory traversal or script injection.
   */
  sanitizeFileName(fileName: string): string {
    // Strip directories and unwanted characters
    const cleanBase = fileName
      .replace(/^.*[\\/]/, '')
      .replace(/[^a-zA-Z0-9._-]/g, '_');
    const timestamp = Date.now();
    const randomSuffix = Math.random().toString(36).substring(2, 8);
    return `${timestamp}_${randomSuffix}_${cleanBase}`;
  },

  /**
   * Uploads an image file to Supabase Storage bucket 'quiz-assets'.
   */
  async uploadQuizImage(
    file: File,
    userId: string = 'usr-generic'
  ): Promise<StorageUploadResult> {
    const validation = this.validateImageFile(file);
    if (!validation.isValid) {
      throw new Error(validation.error);
    }

    const safeName = this.sanitizeFileName(file.name);
    const storagePath = `${userId}/${safeName}`;

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.storage
          .from('quiz-assets')
          .upload(storagePath, file, {
            cacheControl: '3600',
            upsert: false,
            contentType: file.type,
          });

        if (error) {
          throw new Error(`Supabase Storage upload failed: ${error.message}`);
        }

        const { data: publicUrlData } = supabase.storage
          .from('quiz-assets')
          .getPublicUrl(data.path);

        return {
          path: data.path,
          publicUrl: publicUrlData.publicUrl,
          sizeBytes: file.size,
          mimeType: file.type,
        };
      } catch (err: unknown) {
        console.warn('Storage upload encountered error, falling back to mock asset:', err);
      }
    }

    // Offline / Mock fallback mode: Use URL.createObjectURL or simulated preview
    const previewUrl =
      typeof URL !== 'undefined' && URL.createObjectURL
        ? URL.createObjectURL(file)
        : `https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=800&q=80`;

    return {
      path: `mock-assets/${storagePath}`,
      publicUrl: previewUrl,
      sizeBytes: file.size,
      mimeType: file.type,
    };
  },

  /**
   * Deletes an uploaded image from storage.
   */
  async deleteQuizImage(storagePath: string): Promise<{ success: boolean }> {
    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase.storage
          .from('quiz-assets')
          .remove([storagePath]);

        if (error) throw error;
        return { success: true };
      } catch (err) {
        console.warn('Remote file deletion failed:', err);
      }
    }

    return { success: true };
  },
};
