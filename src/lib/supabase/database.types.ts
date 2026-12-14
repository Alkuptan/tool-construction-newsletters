export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      app_settings: {
        Row: {
          cc_emails: string[];
          email_body: string;
          email_subject: string;
          id: boolean;
          photo_keep_originals: boolean;
          photo_max_edge: number;
          photo_quality: number;
          updated_at: string;
        };
        Insert: {
          cc_emails?: string[];
          email_body?: string;
          email_subject?: string;
          id?: boolean;
          photo_keep_originals?: boolean;
          photo_max_edge?: number;
          photo_quality?: number;
          updated_at?: string;
        };
        Update: {
          cc_emails?: string[];
          email_body?: string;
          email_subject?: string;
          id?: boolean;
          photo_keep_originals?: boolean;
          photo_max_edge?: number;
          photo_quality?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      clients: {
        Row: {
          created_at: string;
          created_by: string | null;
          email: string;
          id: string;
          name: string;
          role: Database["public"]["Enums"]["client_role"];
          unit_code: string;
          unit_key: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          email: string;
          id?: string;
          name?: string;
          role?: Database["public"]["Enums"]["client_role"];
          unit_code: string;
          unit_key: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          email?: string;
          id?: string;
          name?: string;
          role?: Database["public"]["Enums"]["client_role"];
          unit_code?: string;
          unit_key?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "clients_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      cycle_units: {
        Row: {
          created_at: string;
          cycle_id: string;
          delivery_date: string | null;
          delivery_text: string;
          description: string;
          export_this_quarter: boolean;
          extra: Json;
          id: string;
          poc: number | null;
          project_id: string | null;
          project_name: string;
          removed: boolean;
          source_sheet: string;
          status_text: string;
          unit_code: string;
          unit_key: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          cycle_id: string;
          delivery_date?: string | null;
          delivery_text?: string;
          description?: string;
          export_this_quarter?: boolean;
          extra?: Json;
          id?: string;
          poc?: number | null;
          project_id?: string | null;
          project_name?: string;
          removed?: boolean;
          source_sheet?: string;
          status_text?: string;
          unit_code: string;
          unit_key: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          cycle_id?: string;
          delivery_date?: string | null;
          delivery_text?: string;
          description?: string;
          export_this_quarter?: boolean;
          extra?: Json;
          id?: string;
          poc?: number | null;
          project_id?: string | null;
          project_name?: string;
          removed?: boolean;
          source_sheet?: string;
          status_text?: string;
          unit_code?: string;
          unit_key?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cycle_units_cycle_id_fkey";
            columns: ["cycle_id"];
            isOneToOne: false;
            referencedRelation: "cycles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cycle_units_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      cycles: {
        Row: {
          archived_at: string | null;
          archived_by: string | null;
          closed_at: string | null;
          created_at: string;
          id: string;
          import_id: string | null;
          opened_by: string | null;
          period_label: string;
          state: Database["public"]["Enums"]["cycle_state"];
          updated_at: string;
        };
        Insert: {
          archived_at?: string | null;
          archived_by?: string | null;
          closed_at?: string | null;
          created_at?: string;
          id?: string;
          import_id?: string | null;
          opened_by?: string | null;
          period_label: string;
          state?: Database["public"]["Enums"]["cycle_state"];
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          archived_by?: string | null;
          closed_at?: string | null;
          created_at?: string;
          id?: string;
          import_id?: string | null;
          opened_by?: string | null;
          period_label?: string;
          state?: Database["public"]["Enums"]["cycle_state"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cycles_archived_by_fkey";
            columns: ["archived_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cycles_import_fkey";
            columns: ["import_id"];
            isOneToOne: false;
            referencedRelation: "imports";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cycles_opened_by_fkey";
            columns: ["opened_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      example_items: {
        Row: {
          created_at: string;
          created_by: string;
          details: string | null;
          id: string;
          status: Database["public"]["Enums"]["item_status"];
          title: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by: string;
          details?: string | null;
          id?: string;
          status?: Database["public"]["Enums"]["item_status"];
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          details?: string | null;
          id?: string;
          status?: Database["public"]["Enums"]["item_status"];
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "example_items_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      imports: {
        Row: {
          applied_at: string | null;
          applied_by: string | null;
          cycle_id: string | null;
          file_name: string;
          id: string;
          payload: Json;
          period_label: string;
          staged_at: string;
          staged_by: string | null;
          status: Database["public"]["Enums"]["import_status"];
          summary: Json;
        };
        Insert: {
          applied_at?: string | null;
          applied_by?: string | null;
          cycle_id?: string | null;
          file_name: string;
          id?: string;
          payload: Json;
          period_label: string;
          staged_at?: string;
          staged_by?: string | null;
          status?: Database["public"]["Enums"]["import_status"];
          summary?: Json;
        };
        Update: {
          applied_at?: string | null;
          applied_by?: string | null;
          cycle_id?: string | null;
          file_name?: string;
          id?: string;
          payload?: Json;
          period_label?: string;
          staged_at?: string;
          staged_by?: string | null;
          status?: Database["public"]["Enums"]["import_status"];
          summary?: Json;
        };
        Relationships: [
          {
            foreignKeyName: "imports_applied_by_fkey";
            columns: ["applied_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "imports_cycle_id_fkey";
            columns: ["cycle_id"];
            isOneToOne: false;
            referencedRelation: "cycles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "imports_staged_by_fkey";
            columns: ["staged_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      newsletters: {
        Row: {
          approved_at: string | null;
          approved_by: string | null;
          converted_at: string | null;
          converted_by: string | null;
          cycle_id: string;
          cycle_unit_id: string;
          draft_at: string | null;
          draft_by: string | null;
          empty_fields: string[];
          file_name: string;
          fingerprint: string;
          frames_without_photo: number[];
          generated_at: string;
          generated_by: string | null;
          id: string;
          jpg_path: string | null;
          pdf_path: string | null;
          pptx_removed_at: string | null;
          sent_at: string | null;
          sent_by: string | null;
          stage: Database["public"]["Enums"]["newsletter_stage"];
          storage_path: string;
          template_version_id: string;
          updated_at: string;
        };
        Insert: {
          approved_at?: string | null;
          approved_by?: string | null;
          converted_at?: string | null;
          converted_by?: string | null;
          cycle_id: string;
          cycle_unit_id: string;
          draft_at?: string | null;
          draft_by?: string | null;
          empty_fields?: string[];
          file_name: string;
          fingerprint?: string;
          frames_without_photo?: number[];
          generated_at?: string;
          generated_by?: string | null;
          id?: string;
          jpg_path?: string | null;
          pdf_path?: string | null;
          pptx_removed_at?: string | null;
          sent_at?: string | null;
          sent_by?: string | null;
          stage?: Database["public"]["Enums"]["newsletter_stage"];
          storage_path: string;
          template_version_id: string;
          updated_at?: string;
        };
        Update: {
          approved_at?: string | null;
          approved_by?: string | null;
          converted_at?: string | null;
          converted_by?: string | null;
          cycle_id?: string;
          cycle_unit_id?: string;
          draft_at?: string | null;
          draft_by?: string | null;
          empty_fields?: string[];
          file_name?: string;
          fingerprint?: string;
          frames_without_photo?: number[];
          generated_at?: string;
          generated_by?: string | null;
          id?: string;
          jpg_path?: string | null;
          pdf_path?: string | null;
          pptx_removed_at?: string | null;
          sent_at?: string | null;
          sent_by?: string | null;
          stage?: Database["public"]["Enums"]["newsletter_stage"];
          storage_path?: string;
          template_version_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "newsletters_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "newsletters_converted_by_fkey";
            columns: ["converted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "newsletters_cycle_unit_id_cycle_id_fkey";
            columns: ["cycle_unit_id", "cycle_id"];
            isOneToOne: false;
            referencedRelation: "cycle_units";
            referencedColumns: ["id", "cycle_id"];
          },
          {
            foreignKeyName: "newsletters_draft_by_fkey";
            columns: ["draft_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "newsletters_generated_by_fkey";
            columns: ["generated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "newsletters_sent_by_fkey";
            columns: ["sent_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "newsletters_template_version_id_fkey";
            columns: ["template_version_id"];
            isOneToOne: false;
            referencedRelation: "template_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      photos: {
        Row: {
          cycle_id: string;
          file_name: string;
          file_size: number;
          height: number | null;
          id: string;
          source_key: string;
          source_path: string;
          storage_path: string;
          taken_at: string | null;
          uploaded_at: string;
          uploaded_by: string | null;
          width: number | null;
        };
        Insert: {
          cycle_id: string;
          file_name: string;
          file_size: number;
          height?: number | null;
          id?: string;
          source_key: string;
          source_path: string;
          storage_path: string;
          taken_at?: string | null;
          uploaded_at?: string;
          uploaded_by?: string | null;
          width?: number | null;
        };
        Update: {
          cycle_id?: string;
          file_name?: string;
          file_size?: number;
          height?: number | null;
          id?: string;
          source_key?: string;
          source_path?: string;
          storage_path?: string;
          taken_at?: string | null;
          uploaded_at?: string;
          uploaded_by?: string | null;
          width?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "photos_cycle_id_fkey";
            columns: ["cycle_id"];
            isOneToOne: false;
            referencedRelation: "cycles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "photos_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          email: string;
          full_name: string;
          id: string;
          is_active: boolean;
          role: Database["public"]["Enums"]["app_role"];
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          email: string;
          full_name: string;
          id: string;
          is_active?: boolean;
          role?: Database["public"]["Enums"]["app_role"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          role?: Database["public"]["Enums"]["app_role"];
          updated_at?: string;
        };
        Relationships: [];
      };
      project_aliases: {
        Row: {
          alias: string;
          created_at: string;
          id: string;
          project_id: string;
        };
        Insert: {
          alias: string;
          created_at?: string;
          id?: string;
          project_id: string;
        };
        Update: {
          alias?: string;
          created_at?: string;
          id?: string;
          project_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "project_aliases_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      project_figures: {
        Row: {
          created_at: string;
          cycle_id: string;
          description: string;
          header: string;
          id: string;
          poc: number | null;
          project_id: string | null;
          project_name: string;
          removed: boolean;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          cycle_id: string;
          description?: string;
          header?: string;
          id?: string;
          poc?: number | null;
          project_id?: string | null;
          project_name: string;
          removed?: boolean;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          cycle_id?: string;
          description?: string;
          header?: string;
          id?: string;
          poc?: number | null;
          project_id?: string | null;
          project_name?: string;
          removed?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "project_figures_cycle_id_fkey";
            columns: ["cycle_id"];
            isOneToOne: false;
            referencedRelation: "cycles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "project_figures_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      projects: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          sort_order: number;
          template_id: string | null;
          unit_pattern: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          sort_order?: number;
          template_id?: string | null;
          unit_pattern?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          sort_order?: number;
          template_id?: string | null;
          unit_pattern?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "projects_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "templates";
            referencedColumns: ["id"];
          },
        ];
      };
      rate_limits: {
        Row: {
          count: number;
          key: string;
          window_start: string;
        };
        Insert: {
          count?: number;
          key: string;
          window_start?: string;
        };
        Update: {
          count?: number;
          key?: string;
          window_start?: string;
        };
        Relationships: [];
      };
      template_versions: {
        Row: {
          file_name: string;
          file_size: number;
          id: string;
          report: Json;
          storage_path: string;
          template_id: string;
          uploaded_at: string;
          uploaded_by: string | null;
          version_no: number;
        };
        Insert: {
          file_name: string;
          file_size: number;
          id?: string;
          report?: Json;
          storage_path: string;
          template_id: string;
          uploaded_at?: string;
          uploaded_by?: string | null;
          version_no: number;
        };
        Update: {
          file_name?: string;
          file_size?: number;
          id?: string;
          report?: Json;
          storage_path?: string;
          template_id?: string;
          uploaded_at?: string;
          uploaded_by?: string | null;
          version_no?: number;
        };
        Relationships: [
          {
            foreignKeyName: "template_versions_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "templates";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "template_versions_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      templates: {
        Row: {
          active_version_id: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          is_default: boolean;
          name: string;
          updated_at: string;
        };
        Insert: {
          active_version_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_default?: boolean;
          name: string;
          updated_at?: string;
        };
        Update: {
          active_version_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_default?: boolean;
          name?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "templates_active_version_fkey";
            columns: ["active_version_id", "id"];
            isOneToOne: false;
            referencedRelation: "template_versions";
            referencedColumns: ["id", "template_id"];
          },
          {
            foreignKeyName: "templates_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      unit_photos: {
        Row: {
          created_at: string;
          cycle_id: string;
          cycle_unit_id: string;
          id: string;
          photo_id: string;
          slot: number | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          cycle_id: string;
          cycle_unit_id: string;
          id?: string;
          photo_id: string;
          slot?: number | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          cycle_id?: string;
          cycle_unit_id?: string;
          id?: string;
          photo_id?: string;
          slot?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "unit_photos_cycle_unit_id_cycle_id_fkey";
            columns: ["cycle_unit_id", "cycle_id"];
            isOneToOne: false;
            referencedRelation: "cycle_units";
            referencedColumns: ["id", "cycle_id"];
          },
          {
            foreignKeyName: "unit_photos_photo_id_cycle_id_fkey";
            columns: ["photo_id", "cycle_id"];
            isOneToOne: false;
            referencedRelation: "photos";
            referencedColumns: ["id", "cycle_id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      apply_import: { Args: { p_import_id: string }; Returns: string };
      can_read_cycle_data: { Args: never; Returns: boolean };
      can_work_cycle: { Args: never; Returns: boolean };
      can_write_templates: { Args: never; Returns: boolean };
      check_rate_limit: {
        Args: { p_max: number; p_scope: string; p_window_seconds: number };
        Returns: boolean;
      };
      current_app_role: {
        Args: never;
        Returns: Database["public"]["Enums"]["app_role"];
      };
      current_excel_headers: { Args: never; Returns: string[] };
      cycle_archive_batch: {
        Args: { p_cycle_id: string; p_limit: number };
        Returns: {
          id: string;
          kind: string;
          path: string;
        }[];
      };
      cycle_archive_summary: {
        Args: { p_cycle_id: string };
        Returns: {
          photos_keep: number;
          photos_remove: number;
          photos_remove_bytes: number;
          pptx_keep: number;
          pptx_remove: number;
          pptx_remove_bytes: number;
        }[];
      };
      email_settings: {
        Args: never;
        Returns: {
          body: string;
          cc_emails: string[];
          subject: string;
        }[];
      };
      is_admin: { Args: never; Returns: boolean };
      name_key: { Args: { value: string }; Returns: string };
      photo_upload_settings: {
        Args: never;
        Returns: {
          keep_originals: boolean;
          max_edge: number;
          quality: number;
        }[];
      };
      storage_usage: {
        Args: never;
        Returns: {
          bucket: string;
          bytes: number;
          files: number;
        }[];
      };
    };
    Enums: {
      app_role: "admin" | "member" | "designer" | "client_relations";
      client_role: "to" | "cc";
      cycle_state: "open" | "closed" | "archived";
      import_status: "staged" | "applied" | "discarded";
      item_status: "open" | "in_progress" | "done";
      newsletter_stage: "generated" | "converted" | "approved" | "draft_made" | "sent";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      app_role: ["admin", "member", "designer", "client_relations"],
      client_role: ["to", "cc"],
      cycle_state: ["open", "closed", "archived"],
      import_status: ["staged", "applied", "discarded"],
      item_status: ["open", "in_progress", "done"],
      newsletter_stage: ["generated", "converted", "approved", "draft_made", "sent"],
    },
  },
} as const;
