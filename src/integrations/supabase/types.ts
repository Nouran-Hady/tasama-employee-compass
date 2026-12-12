export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      dim_location: {
        Row: {
          area: string | null
          city: string | null
          country: string
          created_at: string
          location_id: string
          timezone: string | null
        }
        ComputedFields: never
        Insert: {
          area?: string | null
          city?: string | null
          country: string
          created_at?: string
          location_id?: string
          timezone?: string | null
        }
        Update: {
          area?: string | null
          city?: string | null
          country?: string
          created_at?: string
          location_id?: string
          timezone?: string | null
        }
        Relationships: []
      }
      dim_skill: {
        Row: {
          category_id: string | null
          created_at: string
          description: string | null
          skill_id: string
          skill_name: string
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          description?: string | null
          skill_id?: string
          skill_name: string
        }
        Update: {
          category_id?: string | null
          created_at?: string
          description?: string | null
          skill_id?: string
          skill_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "dim_skill_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "dim_skill_category"
            referencedColumns: ["category_id"]
          },
        ]
      }
      dim_skill_category: {
        Row: {
          category_id: string
          category_name: string
          created_at: string
          description: string | null
          icon: string | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string
          category_name: string
          created_at?: string
          description?: string | null
          icon?: string | null
        }
        Update: {
          category_id?: string
          category_name?: string
          created_at?: string
          description?: string | null
          icon?: string | null
        }
        Relationships: []
      }
      dim_user: {
        Row: {
          auth_user_id: string | null
          created_at: string
          email: string | null
          full_name: string
          job_title: string | null
          linkedin_url: string | null
          profile_photo_url: string | null
          updated_at: string
          user_id: string
          years_of_experience: number | null
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          created_at?: string
          email?: string | null
          full_name: string
          job_title?: string | null
          linkedin_url?: string | null
          profile_photo_url?: string | null
          updated_at?: string
          user_id?: string
          years_of_experience?: number | null
        }
        Update: {
          auth_user_id?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          job_title?: string | null
          linkedin_url?: string | null
          profile_photo_url?: string | null
          updated_at?: string
          user_id?: string
          years_of_experience?: number | null
        }
        Relationships: []
      }
      employee_results: {
        Row: {
          created_at: string
          field_sources: Json | null
          id: string
          processing_status: string | null
          structured_data: Json | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          field_sources?: Json | null
          id?: string
          processing_status?: string | null
          structured_data?: Json | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          field_sources?: Json | null
          id?: string
          processing_status?: string | null
          structured_data?: Json | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      employee_sources: {
        Row: {
          captured_at: string
          created_at: string
          file_name: string | null
          id: string
          parsed_json: Json | null
          raw_json: Json | null
          raw_text: string | null
          source_type: string
          storage_path: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          captured_at?: string
          created_at?: string
          file_name?: string | null
          id?: string
          parsed_json?: Json | null
          raw_json?: Json | null
          raw_text?: string | null
          source_type: string
          storage_path?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          captured_at?: string
          created_at?: string
          file_name?: string | null
          id?: string
          parsed_json?: Json | null
          raw_json?: Json | null
          raw_text?: string | null
          source_type?: string
          storage_path?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      fact_user_skill: {
        Row: {
          extracted_at: string
          id: string
          is_primary_skill: boolean | null
          location_id: string | null
          proficiency_level: number | null
          skill_id: string
          source: string | null
          user_id: string
          years_of_experience: number | null
        }
        ComputedFields: never
        Insert: {
          extracted_at?: string
          id?: string
          is_primary_skill?: boolean | null
          location_id?: string | null
          proficiency_level?: number | null
          skill_id: string
          source?: string | null
          user_id: string
          years_of_experience?: number | null
        }
        Update: {
          extracted_at?: string
          id?: string
          is_primary_skill?: boolean | null
          location_id?: string | null
          proficiency_level?: number | null
          skill_id?: string
          source?: string | null
          user_id?: string
          years_of_experience?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "fact_user_skill_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "dim_location"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "fact_user_skill_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "dim_skill"
            referencedColumns: ["skill_id"]
          },
          {
            foreignKeyName: "fact_user_skill_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "dim_user"
            referencedColumns: ["user_id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          updated_at: string
          user_id: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          updated_at?: string
          user_id: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          updated_at?: string
          user_id?: string
          username?: string | null
        }
        Relationships: []
      }
      saved_analytics: {
        Row: {
          chart_type: string | null
          created_at: string
          description: string | null
          id: string
          query_text: string
          result_data: Json | null
          sql_query: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chart_type?: string | null
          created_at?: string
          description?: string | null
          id?: string
          query_text: string
          result_data?: Json | null
          sql_query?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          chart_type?: string | null
          created_at?: string
          description?: string | null
          id?: string
          query_text?: string
          result_data?: Json | null
          sql_query?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      execute_analytics_query: { Args: { query_text: string }; Returns: Json }
      execute_readonly_query: { Args: { query_text: string }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      search_employees: {
        Args: { max_results?: number; term: string }
        Returns: {
          display_name: string
          employer: string
          job_title: string
          result_id: string
          score: number
          user_id: string
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "hr_manager" | "employee"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "hr_manager", "employee"],
    },
  },
} as const
