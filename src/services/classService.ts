import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { ClassGroup, UserProfile } from '../types';

export const classService = {
  /**
   * Fetch all classes authored by a specific teacher, including enrolled student counts.
   */
  async getClassesByTeacher(teacherId: string): Promise<ClassGroup[]> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data: classesData, error: classesError } = await supabase
      .from('classes')
      .select('id, teacher_id, name, section, join_code, description, created_at')
      .eq('teacher_id', teacherId)
      .order('created_at', { ascending: false });

    if (classesError) {
      throw new Error(`Failed to load classes: ${classesError.message}`);
    }

    if (!classesData || classesData.length === 0) {
      return [];
    }

    // Retrieve active student counts for each class
    const classIds = classesData.map((c) => c.id);
    const { data: membershipsData, error: memError } = await supabase
      .from('class_memberships')
      .select('class_id, id')
      .in('class_id', classIds)
      .eq('status', 'active');

    const countsMap: Record<string, number> = {};
    if (!memError && membershipsData) {
      membershipsData.forEach((m) => {
        countsMap[m.class_id] = (countsMap[m.class_id] || 0) + 1;
      });
    }

    return classesData.map((cls) => ({
      id: cls.id,
      teacher_id: cls.teacher_id,
      name: cls.name,
      section: cls.section || undefined,
      join_code: cls.join_code || '',
      description: cls.description || undefined,
      student_count: countsMap[cls.id] || 0,
      created_at: cls.created_at,
    }));
  },

  /**
   * Fetch a single class by ID.
   */
  async getClassById(classId: string): Promise<ClassGroup | null> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase
      .from('classes')
      .select('*')
      .eq('id', classId)
      .single();

    if (error || !data) {
      return null;
    }

    const { count } = await supabase
      .from('class_memberships')
      .select('id', { count: 'exact', head: true })
      .eq('class_id', classId)
      .eq('status', 'active');

    return {
      id: data.id,
      teacher_id: data.teacher_id,
      name: data.name,
      section: data.section || undefined,
      join_code: data.join_code || '',
      description: data.description || undefined,
      student_count: count || 0,
      created_at: data.created_at,
    };
  },

  /**
   * Create a new class for a teacher.
   */
  async createClass(
    teacherId: string,
    payload: { name: string; section?: string; join_code?: string; description?: string }
  ): Promise<ClassGroup> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const generatedCode =
      payload.join_code?.trim().toUpperCase() ||
      Math.random().toString(36).substring(2, 8).toUpperCase();

    const { data, error } = await supabase
      .from('classes')
      .insert({
        teacher_id: teacherId,
        name: payload.name.trim(),
        section: payload.section?.trim() || null,
        join_code: generatedCode,
        description: payload.description?.trim() || null,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to create class: ${error?.message || 'Unknown error'}`);
    }

    return {
      id: data.id,
      teacher_id: data.teacher_id,
      name: data.name,
      section: data.section || undefined,
      join_code: data.join_code || '',
      description: data.description || undefined,
      student_count: 0,
      created_at: data.created_at,
    };
  },

  /**
   * Fetch all enrolled students in a class.
   */
  async getClassStudents(classId: string): Promise<UserProfile[]> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase
      .from('class_memberships')
      .select(`
        student_id,
        status,
        profiles:student_id (
          id,
          email,
          full_name,
          role,
          school_or_institution,
          student_id_number,
          avatar_url,
          created_at,
          updated_at
        )
      `)
      .eq('class_id', classId)
      .eq('status', 'active');

    if (error || !data) {
      return [];
    }

    return data
      .map((item: any) => item.profiles)
      .filter((p: any): p is UserProfile => Boolean(p));
  },

  /**
   * Delete a class.
   */
  async deleteClass(classId: string): Promise<void> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { error } = await supabase.from('classes').delete().eq('id', classId);
    if (error) {
      throw new Error(`Failed to delete class: ${error.message}`);
    }
  },
};
