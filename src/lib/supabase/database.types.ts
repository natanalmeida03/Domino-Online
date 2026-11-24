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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      hands: {
        Row: {
          round_id: string
          seat: number
          tiles: Json
          user_id: string | null
        }
        Insert: {
          round_id: string
          seat: number
          tiles: Json
          user_id?: string | null
        }
        Update: {
          round_id?: string
          seat?: number
          tiles?: Json
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hands_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      matches: {
        Row: {
          created_at: string
          finished_at: string | null
          forfeit_seat: number | null
          id: string
          room_id: string
          status: Database["public"]["Enums"]["match_status"]
          team0_score: number
          team1_score: number
          winner_team: number | null
        }
        Insert: {
          created_at?: string
          finished_at?: string | null
          forfeit_seat?: number | null
          id?: string
          room_id: string
          status?: Database["public"]["Enums"]["match_status"]
          team0_score?: number
          team1_score?: number
          winner_team?: number | null
        }
        Update: {
          created_at?: string
          finished_at?: string | null
          forfeit_seat?: number | null
          id?: string
          room_id?: string
          status?: Database["public"]["Enums"]["match_status"]
          team0_score?: number
          team1_score?: number
          winner_team?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "matches_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      moves: {
        Row: {
          created_at: string
          id: number
          round_id: string
          seat: number
          side: Database["public"]["Enums"]["board_side"] | null
          tile: Json | null
          type: Database["public"]["Enums"]["move_type"]
        }
        Insert: {
          created_at?: string
          id?: never
          round_id: string
          seat: number
          side?: Database["public"]["Enums"]["board_side"] | null
          tile?: Json | null
          type: Database["public"]["Enums"]["move_type"]
        }
        Update: {
          created_at?: string
          id?: never
          round_id?: string
          seat?: number
          side?: Database["public"]["Enums"]["board_side"] | null
          tile?: Json | null
          type?: Database["public"]["Enums"]["move_type"]
        }
        Relationships: [
          {
            foreignKeyName: "moves_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          display_name: string
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      room_players: {
        Row: {
          bot_level: Database["public"]["Enums"]["bot_level"] | null
          bot_name: string | null
          id: string
          is_ready: boolean
          joined_at: string
          last_seen_at: string
          left_at: string | null
          room_id: string
          seat: number
          team: number
          user_id: string | null
        }
        Insert: {
          bot_level?: Database["public"]["Enums"]["bot_level"] | null
          bot_name?: string | null
          id?: string
          is_ready?: boolean
          joined_at?: string
          last_seen_at?: string
          left_at?: string | null
          room_id: string
          seat: number
          team?: number
          user_id?: string | null
        }
        Update: {
          bot_level?: Database["public"]["Enums"]["bot_level"] | null
          bot_name?: string | null
          id?: string
          is_ready?: boolean
          joined_at?: string
          last_seen_at?: string
          left_at?: string | null
          room_id?: string
          seat?: number
          team?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "room_players_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          code: string
          created_at: string
          host_id: string
          id: string
          last_activity_at: string
          max_players: number
          status: Database["public"]["Enums"]["room_status"]
          target_score: number
          turn_time: number | null
          visibility: Database["public"]["Enums"]["room_visibility"]
        }
        Insert: {
          code: string
          created_at?: string
          host_id: string
          id?: string
          last_activity_at?: string
          max_players?: number
          status?: Database["public"]["Enums"]["room_status"]
          target_score?: number
          turn_time?: number | null
          visibility?: Database["public"]["Enums"]["room_visibility"]
        }
        Update: {
          code?: string
          created_at?: string
          host_id?: string
          id?: string
          last_activity_at?: string
          max_players?: number
          status?: Database["public"]["Enums"]["room_status"]
          target_score?: number
          turn_time?: number | null
          visibility?: Database["public"]["Enums"]["room_visibility"]
        }
        Relationships: []
      }
      rounds: {
        Row: {
          board: Json
          created_at: string
          current_seat: number
          domino_type: Database["public"]["Enums"]["domino_type"] | null
          end_reason: Database["public"]["Enums"]["round_end_reason"] | null
          final_hands: Json | null
          finished_at: string | null
          id: string
          match_id: string
          move_count: number
          multiplier: number
          number: number
          points: number
          starting_seat: number
          status: Database["public"]["Enums"]["round_status"]
          tile_counts: number[]
          turn_started_at: string
          winner_seat: number | null
          winner_team: number | null
        }
        Insert: {
          board?: Json
          created_at?: string
          current_seat: number
          domino_type?: Database["public"]["Enums"]["domino_type"] | null
          end_reason?: Database["public"]["Enums"]["round_end_reason"] | null
          final_hands?: Json | null
          finished_at?: string | null
          id?: string
          match_id: string
          move_count?: number
          multiplier?: number
          number: number
          points?: number
          starting_seat: number
          status?: Database["public"]["Enums"]["round_status"]
          tile_counts?: number[]
          turn_started_at?: string
          winner_seat?: number | null
          winner_team?: number | null
        }
        Update: {
          board?: Json
          created_at?: string
          current_seat?: number
          domino_type?: Database["public"]["Enums"]["domino_type"] | null
          end_reason?: Database["public"]["Enums"]["round_end_reason"] | null
          final_hands?: Json | null
          finished_at?: string | null
          id?: string
          match_id?: string
          move_count?: number
          multiplier?: number
          number?: number
          points?: number
          starting_seat?: number
          status?: Database["public"]["Enums"]["round_status"]
          tile_counts?: number[]
          turn_started_at?: string
          winner_seat?: number | null
          winner_team?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "rounds_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_bot: {
        Args: {
          p_level: Database["public"]["Enums"]["bot_level"]
          p_name: string
          p_room_id: string
          p_seat: number
          p_user_id: string
        }
        Returns: string
      }
      cancel_match: {
        Args: { p_close_room?: boolean; p_room_id: string; p_user_id: string }
        Returns: string
      }
      cleanup_abandoned_rooms: {
        Args: never
        Returns: {
          rooms_deleted: number
          users_deleted: number
        }[]
      }
      close_stale_waiting_rooms: { Args: never; Returns: number }
      forfeit_match: {
        Args: { p_absent_seconds?: number; p_room_id: string; p_user_id: string }
        Returns: string
      }
      join_room: {
        Args: { p_code: string; p_user_id: string }
        Returns: {
          room_id: string
          seat: number
          status: string
        }[]
      }
      leave_room: {
        Args: { p_room_id: string; p_user_id: string }
        Returns: string
      }
      remove_bot: {
        Args: { p_bot_id: string; p_room_id: string; p_user_id: string }
        Returns: string
      }
      start_match: {
        Args: {
          p_hands: Json
          p_room_id: string
          p_starting_seat: number
          p_user_id: string
        }
        Returns: {
          match_id: string
          round_id: string
          status: string
        }[]
      }
      record_moves: {
        Args: {
          p_board: Json
          p_current_seat: number
          p_expected_move_count: number
          p_hands: Json
          p_moves: Json
          p_result?: Json
          p_round_id: string
          p_timeout_seconds?: number
        }
        Returns: {
          match_finished: boolean
          round_finished: boolean
          status: string
        }[]
      }
      start_next_round: {
        Args: { p_hands: Json; p_match_id: string; p_starting_seat: number }
        Returns: {
          round_id: string
          status: string
        }[]
      }
      swap_players: {
        Args: {
          p_first_key: string
          p_room_id: string
          p_second_key: string
          p_user_id: string
        }
        Returns: string
      }
      touch_player: {
        Args: { p_room_id: string; p_user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      board_side: "left" | "right"
      bot_level: "easy" | "medium" | "hard"
      domino_type: "simple" | "double" | "both_ends" | "double_both_ends"
      match_status: "playing" | "finished" | "cancelled"
      move_type: "play" | "pass"
      room_status: "waiting" | "playing" | "finished"
      room_visibility: "public" | "private"
      round_end_reason: "domino" | "blocked"
      round_status: "playing" | "finished"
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
      board_side: ["left", "right"],
      bot_level: ["easy", "medium", "hard"],
      domino_type: ["simple", "double", "both_ends", "double_both_ends"],
      match_status: ["playing", "finished", "cancelled"],
      move_type: ["play", "pass"],
      room_status: ["waiting", "playing", "finished"],
      room_visibility: ["public", "private"],
      round_end_reason: ["domino", "blocked"],
      round_status: ["playing", "finished"],
    },
  },
} as const
