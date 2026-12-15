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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      admin_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          comment: string | null
          created_at: string
          details: Json
          id: number
          target_id: string | null
          target_type: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          comment?: string | null
          created_at?: string
          details?: Json
          id?: never
          target_id?: string | null
          target_type: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          comment?: string | null
          created_at?: string
          details?: Json
          id?: never
          target_id?: string | null
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      availability_exceptions: {
        Row: {
          date: string
          end_time: string | null
          id: string
          start_time: string | null
          tutor_id: string
          type: Database["public"]["Enums"]["availability_exception_type"]
        }
        Insert: {
          date: string
          end_time?: string | null
          id?: string
          start_time?: string | null
          tutor_id: string
          type: Database["public"]["Enums"]["availability_exception_type"]
        }
        Update: {
          date?: string
          end_time?: string | null
          id?: string
          start_time?: string | null
          tutor_id?: string
          type?: Database["public"]["Enums"]["availability_exception_type"]
        }
        Relationships: [
          {
            foreignKeyName: "availability_exceptions_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "public_tutors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "availability_exceptions_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
        ]
      }
      availability_rules: {
        Row: {
          end_time: string
          id: string
          start_time: string
          tutor_id: string
          weekday: number
        }
        Insert: {
          end_time: string
          id?: string
          start_time: string
          tutor_id: string
          weekday: number
        }
        Update: {
          end_time?: string
          id?: string
          start_time?: string
          tutor_id?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "availability_rules_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "public_tutors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "availability_rules_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          consumer_consent_at: string | null
          created_at: string
          duration_min: number
          id: string
          mode: Database["public"]["Enums"]["lesson_mode"]
          notes: string | null
          offering_id: string | null
          pay_direct: boolean
          payer_id: string
          series_payment: Database["public"]["Enums"]["series_payment"] | null
          series_weeks: number | null
          status: Database["public"]["Enums"]["booking_status"]
          stripe_payment_method_id: string | null
          student_id: string
          total_amount: number
          tutor_id: string
          type: Database["public"]["Enums"]["booking_type"]
          updated_at: string
        }
        Insert: {
          consumer_consent_at?: string | null
          created_at?: string
          duration_min: number
          id?: string
          mode: Database["public"]["Enums"]["lesson_mode"]
          notes?: string | null
          offering_id?: string | null
          pay_direct?: boolean
          payer_id: string
          series_payment?: Database["public"]["Enums"]["series_payment"] | null
          series_weeks?: number | null
          status?: Database["public"]["Enums"]["booking_status"]
          stripe_payment_method_id?: string | null
          student_id: string
          total_amount: number
          tutor_id: string
          type: Database["public"]["Enums"]["booking_type"]
          updated_at?: string
        }
        Update: {
          consumer_consent_at?: string | null
          created_at?: string
          duration_min?: number
          id?: string
          mode?: Database["public"]["Enums"]["lesson_mode"]
          notes?: string | null
          offering_id?: string | null
          pay_direct?: boolean
          payer_id?: string
          series_payment?: Database["public"]["Enums"]["series_payment"] | null
          series_weeks?: number | null
          status?: Database["public"]["Enums"]["booking_status"]
          stripe_payment_method_id?: string | null
          student_id?: string
          total_amount?: number
          tutor_id?: string
          type?: Database["public"]["Enums"]["booking_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_offering_id_fkey"
            columns: ["offering_id"]
            isOneToOne: false
            referencedRelation: "tutor_offerings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "public_tutors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          closed_at: string | null
          closed_reason: string | null
          contact_unlocked: boolean
          created_at: string
          id: string
          last_message_at: string | null
          parent_id: string
          parent_last_read_at: string | null
          tutor_id: string
          tutor_last_read_at: string | null
        }
        Insert: {
          closed_at?: string | null
          closed_reason?: string | null
          contact_unlocked?: boolean
          created_at?: string
          id?: string
          last_message_at?: string | null
          parent_id: string
          parent_last_read_at?: string | null
          tutor_id: string
          tutor_last_read_at?: string | null
        }
        Update: {
          closed_at?: string | null
          closed_reason?: string | null
          contact_unlocked?: boolean
          created_at?: string
          id?: string
          last_message_at?: string | null
          parent_id?: string
          parent_last_read_at?: string | null
          tutor_id?: string
          tutor_last_read_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversations_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "public_tutors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
        ]
      }
      disputes: {
        Row: {
          admin_id: string | null
          created_at: string
          description: string | null
          id: string
          lesson_id: string
          number: number
          opened_by: string
          reason: string
          resolution_amount: number | null
          resolved_at: string | null
          status: Database["public"]["Enums"]["dispute_status"]
        }
        Insert: {
          admin_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          lesson_id: string
          number?: never
          opened_by: string
          reason: string
          resolution_amount?: number | null
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["dispute_status"]
        }
        Update: {
          admin_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          lesson_id?: string
          number?: never
          opened_by?: string
          reason?: string
          resolution_amount?: number | null
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["dispute_status"]
        }
        Relationships: [
          {
            foreignKeyName: "disputes_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disputes_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disputes_opened_by_fkey"
            columns: ["opened_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      external_busy: {
        Row: {
          calendar_id: string
          ends_at: string
          id: number
          starts_at: string
          tutor_id: string
        }
        Insert: {
          calendar_id: string
          ends_at: string
          id?: never
          starts_at: string
          tutor_id: string
        }
        Update: {
          calendar_id?: string
          ends_at?: string
          id?: never
          starts_at?: string
          tutor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "external_busy_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "tutor_external_calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "external_busy_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "public_tutors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "external_busy_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
        ]
      }
      invites: {
        Row: {
          code: string
          created_at: string
          email: string | null
          id: string
          tutor_id: string
          used_at: string | null
          used_by: string | null
        }
        Insert: {
          code: string
          created_at?: string
          email?: string | null
          id?: string
          tutor_id: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          email?: string | null
          id?: string
          tutor_id?: string
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invites_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "public_tutors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invites_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invites_used_by_fkey"
            columns: ["used_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_events: {
        Row: {
          actor_id: string | null
          created_at: string
          from_status: Database["public"]["Enums"]["lesson_status"] | null
          id: number
          lesson_id: string
          reason: string | null
          to_status: Database["public"]["Enums"]["lesson_status"]
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          from_status?: Database["public"]["Enums"]["lesson_status"] | null
          id?: never
          lesson_id: string
          reason?: string | null
          to_status: Database["public"]["Enums"]["lesson_status"]
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          from_status?: Database["public"]["Enums"]["lesson_status"] | null
          id?: never
          lesson_id?: string
          reason?: string | null
          to_status?: Database["public"]["Enums"]["lesson_status"]
        }
        Relationships: [
          {
            foreignKeyName: "lesson_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_events_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_notes: {
        Row: {
          created_at: string
          homework: string | null
          id: string
          lesson_id: string
          progress: number | null
          to_improve: string | null
          topic: string | null
          updated_at: string
          went_well: string | null
        }
        Insert: {
          created_at?: string
          homework?: string | null
          id?: string
          lesson_id: string
          progress?: number | null
          to_improve?: string | null
          topic?: string | null
          updated_at?: string
          went_well?: string | null
        }
        Update: {
          created_at?: string
          homework?: string | null
          id?: string
          lesson_id?: string
          progress?: number | null
          to_improve?: string | null
          topic?: string | null
          updated_at?: string
          went_well?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lesson_notes_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: true
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_private_notes: {
        Row: {
          body: string
          lesson_id: string
          tutor_id: string
          updated_at: string
        }
        Insert: {
          body: string
          lesson_id: string
          tutor_id: string
          updated_at?: string
        }
        Update: {
          body?: string
          lesson_id?: string
          tutor_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_private_notes_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: true
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_private_notes_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "public_tutors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_private_notes_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_reschedule_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          id: string
          lesson_id: string
          message: string | null
          new_starts_at: string
          requested_by: string
          status: Database["public"]["Enums"]["reschedule_status"]
        }
        Insert: {
          created_at?: string
          decided_at?: string | null
          id?: string
          lesson_id: string
          message?: string | null
          new_starts_at: string
          requested_by: string
          status?: Database["public"]["Enums"]["reschedule_status"]
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          id?: string
          lesson_id?: string
          message?: string | null
          new_starts_at?: string
          requested_by?: string
          status?: Database["public"]["Enums"]["reschedule_status"]
        }
        Relationships: [
          {
            foreignKeyName: "lesson_reschedule_requests_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_reschedule_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lessons: {
        Row: {
          address: string | null
          booking_id: string
          cancelled_at: string | null
          cancelled_by: string | null
          completion_reason:
            | Database["public"]["Enums"]["completion_reason"]
            | null
          created_at: string
          ends_at: string
          hold_expires_at: string | null
          id: string
          meeting_url: string | null
          mode: Database["public"]["Enums"]["lesson_mode"]
          number: number
          package_purchase_id: string | null
          payment_id: string | null
          platform_fee: number | null
          price: number
          starts_at: string
          status: Database["public"]["Enums"]["lesson_status"]
          student_id: string
          transfer_id: string | null
          tutor_id: string
          tutor_net: number | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          booking_id: string
          cancelled_at?: string | null
          cancelled_by?: string | null
          completion_reason?:
            | Database["public"]["Enums"]["completion_reason"]
            | null
          created_at?: string
          ends_at: string
          hold_expires_at?: string | null
          id?: string
          meeting_url?: string | null
          mode: Database["public"]["Enums"]["lesson_mode"]
          number?: never
          package_purchase_id?: string | null
          payment_id?: string | null
          platform_fee?: number | null
          price: number
          starts_at: string
          status: Database["public"]["Enums"]["lesson_status"]
          student_id: string
          transfer_id?: string | null
          tutor_id: string
          tutor_net?: number | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          booking_id?: string
          cancelled_at?: string | null
          cancelled_by?: string | null
          completion_reason?:
            | Database["public"]["Enums"]["completion_reason"]
            | null
          created_at?: string
          ends_at?: string
          hold_expires_at?: string | null
          id?: string
          meeting_url?: string | null
          mode?: Database["public"]["Enums"]["lesson_mode"]
          number?: never
          package_purchase_id?: string | null
          payment_id?: string | null
          platform_fee?: number | null
          price?: number
          starts_at?: string
          status?: Database["public"]["Enums"]["lesson_status"]
          student_id?: string
          transfer_id?: string | null
          tutor_id?: string
          tutor_net?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lessons_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_package_purchase_id_fkey"
            columns: ["package_purchase_id"]
            isOneToOne: false
            referencedRelation: "package_purchases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "transfers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "public_tutors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          removed_at: string | null
          attachments: Json
          body: string
          conversation_id: string
          created_at: string
          id: string
          is_masked: boolean
          moderated_at: string | null
          reported_at: string | null
          reported_by: string | null
          sender_id: string
        }
        Insert: {
          removed_at?: string | null
          attachments?: Json
          body: string
          conversation_id: string
          created_at?: string
          id?: string
          is_masked?: boolean
          moderated_at?: string | null
          reported_at?: string | null
          reported_by?: string | null
          sender_id: string
        }
        Update: {
          removed_at?: string | null
          attachments?: Json
          body?: string
          conversation_id?: string
          created_at?: string
          id?: string
          is_masked?: boolean
          moderated_at?: string | null
          reported_at?: string | null
          reported_by?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_reported_by_fkey"
            columns: ["reported_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          channel: Database["public"]["Enums"]["notification_channel"]
          created_at: string
          dedupe_key: string | null
          error: string | null
          id: string
          payload: Json
          read_at: string | null
          scheduled_for: string
          sent_at: string | null
          sent_via: string | null
          type: string
          user_id: string
        }
        Insert: {
          channel?: Database["public"]["Enums"]["notification_channel"]
          created_at?: string
          dedupe_key?: string | null
          error?: string | null
          id?: string
          payload?: Json
          read_at?: string | null
          scheduled_for?: string
          sent_at?: string | null
          sent_via?: string | null
          type: string
          user_id: string
        }
        Update: {
          channel?: Database["public"]["Enums"]["notification_channel"]
          created_at?: string
          dedupe_key?: string | null
          error?: string | null
          id?: string
          payload?: Json
          read_at?: string | null
          scheduled_for?: string
          sent_at?: string | null
          sent_via?: string | null
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      package_purchases: {
        Row: {
          amount: number
          booking_id: string
          created_at: string
          id: string
          lessons_total: number
          lessons_used: number
          refunded_amount: number
          status: string
          student_id: string
          tutor_id: string
          valid_until: string
        }
        Insert: {
          amount: number
          booking_id: string
          created_at?: string
          id?: string
          lessons_total: number
          lessons_used?: number
          refunded_amount?: number
          status?: string
          student_id: string
          tutor_id: string
          valid_until: string
        }
        Update: {
          amount?: number
          booking_id?: string
          created_at?: string
          id?: string
          lessons_total?: number
          lessons_used?: number
          refunded_amount?: number
          status?: string
          student_id?: string
          tutor_id?: string
          valid_until?: string
        }
        Relationships: [
          {
            foreignKeyName: "package_purchases_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "package_purchases_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "package_purchases_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "public_tutors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "package_purchases_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          booking_id: string | null
          created_at: string
          id: string
          lesson_id: string | null
          method: string | null
          needs_attention: boolean
          number: number
          payer_id: string
          status: Database["public"]["Enums"]["payment_status"]
          stripe_charge_id: string | null
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          updated_at: string
        }
        Insert: {
          amount: number
          booking_id?: string | null
          created_at?: string
          id?: string
          lesson_id?: string | null
          method?: string | null
          needs_attention?: boolean
          number?: never
          payer_id: string
          status?: Database["public"]["Enums"]["payment_status"]
          stripe_charge_id?: string | null
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          booking_id?: string | null
          created_at?: string
          id?: string
          lesson_id?: string | null
          method?: string | null
          needs_attention?: boolean
          number?: never
          payer_id?: string
          status?: Database["public"]["Enums"]["payment_status"]
          stripe_charge_id?: string | null
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          city: string | null
          created_at: string
          deleted_at: string | null
          deletion_requested_at: string | null
          full_name: string
          ical_token: string
          id: string
          is_suspended: boolean
          marketing_consent: boolean
          interest_subject_ids: number[]
          notification_prefs: Json
          phone: string | null
          role: Database["public"]["Enums"]["user_role"]
          signup_completed_at: string | null
          stripe_customer_id: string | null
          updated_at: string
        }
        Insert: {
          city?: string | null
          created_at?: string
          deleted_at?: string | null
          deletion_requested_at?: string | null
          full_name?: string
          ical_token?: string
          id: string
          is_suspended?: boolean
          marketing_consent?: boolean
          interest_subject_ids?: number[]
          notification_prefs?: Json
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          signup_completed_at?: string | null
          stripe_customer_id?: string | null
          updated_at?: string
        }
        Update: {
          city?: string | null
          created_at?: string
          deleted_at?: string | null
          deletion_requested_at?: string | null
          full_name?: string
          ical_token?: string
          id?: string
          is_suspended?: boolean
          marketing_consent?: boolean
          interest_subject_ids?: number[]
          notification_prefs?: Json
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          signup_completed_at?: string | null
          stripe_customer_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      favorite_tutors: {
        Row: {
          created_at: string
          tutor_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          tutor_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          tutor_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorite_tutors_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorite_tutors_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      standing_slots: {
        Row: {
          address: string | null
          auto_charge: boolean | null
          booking_id: string | null
          created_at: string
          created_by: string
          duration_min: number
          ended_at: string | null
          first_date: string
          generated_until: string | null
          id: string
          mode: Database["public"]["Enums"]["lesson_mode"]
          note: string | null
          offering_id: string
          payer_id: string
          start_time: string
          status: Database["public"]["Enums"]["standing_status"]
          student_id: string
          tutor_id: string
          updated_at: string
          weekday: number
        }
        Insert: {
          address?: string | null
          auto_charge?: boolean | null
          booking_id?: string | null
          created_at?: string
          created_by: string
          duration_min: number
          ended_at?: string | null
          first_date: string
          generated_until?: string | null
          id?: string
          mode: Database["public"]["Enums"]["lesson_mode"]
          note?: string | null
          offering_id: string
          payer_id: string
          start_time: string
          status?: Database["public"]["Enums"]["standing_status"]
          student_id: string
          tutor_id: string
          updated_at?: string
          weekday: number
        }
        Update: {
          address?: string | null
          auto_charge?: boolean | null
          booking_id?: string | null
          created_at?: string
          created_by?: string
          duration_min?: number
          ended_at?: string | null
          first_date?: string
          generated_until?: string | null
          id?: string
          mode?: Database["public"]["Enums"]["lesson_mode"]
          note?: string | null
          offering_id?: string
          payer_id?: string
          start_time?: string
          status?: Database["public"]["Enums"]["standing_status"]
          student_id?: string
          tutor_id?: string
          updated_at?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "standing_slots_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "standing_slots_offering_id_fkey"
            columns: ["offering_id"]
            isOneToOne: false
            referencedRelation: "tutor_offerings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "standing_slots_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "standing_slots_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "standing_slots_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
        ]
      }
      push_tokens: {
        Row: {
          created_at: string
          last_seen_at: string
          platform: string
          token: string
          user_id: string
        }
        Insert: {
          created_at?: string
          last_seen_at?: string
          platform: string
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          last_seen_at?: string
          platform?: string
          token?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          hits: number
          key: string
          window_start: string
        }
        Insert: {
          hits?: number
          key: string
          window_start: string
        }
        Update: {
          hits?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      refunds: {
        Row: {
          amount: number
          created_at: string
          id: string
          lesson_id: string | null
          number: number
          payment_id: string
          reason: string | null
          stripe_refund_id: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          lesson_id?: string | null
          number?: never
          payment_id: string
          reason?: string | null
          stripe_refund_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          lesson_id?: string | null
          number?: never
          payment_id?: string
          reason?: string | null
          stripe_refund_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "refunds_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refunds_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          author_id: string
          created_at: string
          id: string
          is_hidden: boolean
          lesson_id: string
          moderated_at: string | null
          rating: number
          reported_at: string | null
          reported_by: string | null
          text: string | null
          tutor_id: string
        }
        Insert: {
          author_id: string
          created_at?: string
          id?: string
          is_hidden?: boolean
          lesson_id: string
          moderated_at?: string | null
          rating: number
          reported_at?: string | null
          reported_by?: string | null
          text?: string | null
          tutor_id: string
        }
        Update: {
          author_id?: string
          created_at?: string
          id?: string
          is_hidden?: boolean
          lesson_id?: string
          moderated_at?: string | null
          rating?: number
          reported_at?: string | null
          reported_by?: string | null
          text?: string | null
          tutor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: true
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_reported_by_fkey"
            columns: ["reported_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "public_tutors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
        ]
      }
      settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      stripe_events: {
        Row: {
          id: string
          processed_at: string
          type: string
        }
        Insert: {
          id: string
          processed_at?: string
          type: string
        }
        Update: {
          id?: string
          processed_at?: string
          type?: string
        }
        Relationships: []
      }
      students: {
        Row: {
          created_at: string
          first_name: string
          goals: string | null
          id: string
          level: Database["public"]["Enums"]["student_level"]
          notes: string | null
          parent_id: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          first_name: string
          goals?: string | null
          id?: string
          level: Database["public"]["Enums"]["student_level"]
          notes?: string | null
          parent_id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          first_name?: string
          goals?: string | null
          id?: string
          level?: Database["public"]["Enums"]["student_level"]
          notes?: string | null
          parent_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "students_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "students_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subjects: {
        Row: {
          category: string
          id: number
          name: string
          name_genitive: string
          popularity: number
          slug: string
        }
        Insert: {
          category: string
          id?: never
          name: string
          name_genitive: string
          popularity?: number
          slug: string
        }
        Update: {
          category?: string
          id?: never
          name?: string
          name_genitive?: string
          popularity?: number
          slug?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          created_at: string
          current_period_end: string | null
          id: string
          status: string
          stripe_subscription_id: string
          tutor_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          current_period_end?: string | null
          id?: string
          status: string
          stripe_subscription_id: string
          tutor_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_period_end?: string | null
          id?: string
          status?: string
          stripe_subscription_id?: string
          tutor_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "public_tutors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
        ]
      }
      transfers: {
        Row: {
          amount: number
          created_at: string
          id: string
          lesson_id: string
          number: number
          status: Database["public"]["Enums"]["transfer_status"]
          stripe_transfer_id: string | null
          tutor_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          lesson_id: string
          number?: never
          status?: Database["public"]["Enums"]["transfer_status"]
          stripe_transfer_id?: string | null
          tutor_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          lesson_id?: string
          number?: never
          status?: Database["public"]["Enums"]["transfer_status"]
          stripe_transfer_id?: string | null
          tutor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transfers_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: true
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transfers_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "public_tutors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transfers_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
        ]
      }
      tutor_external_calendars: {
        Row: {
          busy_count: number
          created_at: string
          id: string
          label: string
          last_error: string | null
          last_synced_at: string | null
          tutor_id: string
          url: string
        }
        Insert: {
          busy_count?: number
          created_at?: string
          id?: string
          label?: string
          last_error?: string | null
          last_synced_at?: string | null
          tutor_id: string
          url: string
        }
        Update: {
          busy_count?: number
          created_at?: string
          id?: string
          label?: string
          last_error?: string | null
          last_synced_at?: string | null
          tutor_id?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "tutor_external_calendars_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "public_tutors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tutor_external_calendars_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
        ]
      }
      tutor_offerings: {
        Row: {
          created_at: string
          id: string
          levels: Database["public"]["Enums"]["student_level"][]
          modes: Database["public"]["Enums"]["lesson_mode"][]
          package4_discount_pct: number
          package8_discount_pct: number
          price_45: number | null
          price_60: number | null
          price_90: number | null
          subject_id: number
          tutor_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          levels: Database["public"]["Enums"]["student_level"][]
          modes: Database["public"]["Enums"]["lesson_mode"][]
          package4_discount_pct?: number
          package8_discount_pct?: number
          price_45?: number | null
          price_60?: number | null
          price_90?: number | null
          subject_id: number
          tutor_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          levels?: Database["public"]["Enums"]["student_level"][]
          modes?: Database["public"]["Enums"]["lesson_mode"][]
          package4_discount_pct?: number
          package8_discount_pct?: number
          price_45?: number | null
          price_60?: number | null
          price_90?: number | null
          subject_id?: number
          tutor_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tutor_offerings_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tutor_offerings_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "public_tutors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tutor_offerings_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
        ]
      }
      tutor_students: {
        Row: {
          created_at: string
          first_paid_at: string | null
          id: string
          invite_id: string | null
          source: Database["public"]["Enums"]["student_source"]
          student_id: string
          tutor_id: string
        }
        Insert: {
          created_at?: string
          first_paid_at?: string | null
          id?: string
          invite_id?: string | null
          source?: Database["public"]["Enums"]["student_source"]
          student_id: string
          tutor_id: string
        }
        Update: {
          created_at?: string
          first_paid_at?: string | null
          id?: string
          invite_id?: string | null
          source?: Database["public"]["Enums"]["student_source"]
          student_id?: string
          tutor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tutor_students_invite_id_fkey"
            columns: ["invite_id"]
            isOneToOne: false
            referencedRelation: "invites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tutor_students_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tutor_students_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "public_tutors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tutor_students_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
        ]
      }
      tutors: {
        Row: {
          address: string | null
          auto_accept: boolean
          bio: string | null
          buffer_min: number
          cancellation_count: number
          cancellation_window_h: number
          city: string | null
          created_at: string
          details_submitted: boolean
          display_name: string
          district: string | null
          education: string | null
          experience: string | null
          ical_token: string
          intro_started_at: string | null
          id: string
          is_super: boolean
          is_verified: boolean
          lat: number | null
          lng: number | null
          max_horizon_days: number
          meeting_link: string | null
          min_notice_h: number
          no_show_count: number
          payouts_enabled: boolean
          photo_url: string | null
          plan: Database["public"]["Enums"]["tutor_plan"]
          plan_renews_at: string | null
          rank_score: number
          rating_avg: number | null
          rating_count: number
          slot_step_min: number
          slug: string
          status: Database["public"]["Enums"]["tutor_status"]
          stripe_account_id: string | null
          stripe_requirements: string[]
          terms_accepted_at: string | null
          travel_radius_km: number | null
          trial_price_pct: number | null
          updated_at: string
          vacation_mode: boolean
          video_url: string | null
        }
        Insert: {
          address?: string | null
          auto_accept?: boolean
          bio?: string | null
          buffer_min?: number
          cancellation_count?: number
          cancellation_window_h?: number
          city?: string | null
          created_at?: string
          details_submitted?: boolean
          display_name?: string
          district?: string | null
          education?: string | null
          experience?: string | null
          ical_token?: string
          intro_started_at?: string | null
          id: string
          is_super?: boolean
          is_verified?: boolean
          lat?: number | null
          lng?: number | null
          max_horizon_days?: number
          meeting_link?: string | null
          min_notice_h?: number
          no_show_count?: number
          payouts_enabled?: boolean
          photo_url?: string | null
          plan?: Database["public"]["Enums"]["tutor_plan"]
          plan_renews_at?: string | null
          rank_score?: number
          rating_avg?: number | null
          rating_count?: number
          slot_step_min?: number
          slug: string
          status?: Database["public"]["Enums"]["tutor_status"]
          stripe_account_id?: string | null
          stripe_requirements?: string[]
          terms_accepted_at?: string | null
          travel_radius_km?: number | null
          trial_price_pct?: number | null
          updated_at?: string
          vacation_mode?: boolean
          video_url?: string | null
        }
        Update: {
          address?: string | null
          auto_accept?: boolean
          bio?: string | null
          buffer_min?: number
          cancellation_count?: number
          cancellation_window_h?: number
          city?: string | null
          created_at?: string
          details_submitted?: boolean
          display_name?: string
          district?: string | null
          education?: string | null
          experience?: string | null
          ical_token?: string
          intro_started_at?: string | null
          id?: string
          is_super?: boolean
          is_verified?: boolean
          lat?: number | null
          lng?: number | null
          max_horizon_days?: number
          meeting_link?: string | null
          min_notice_h?: number
          no_show_count?: number
          payouts_enabled?: boolean
          photo_url?: string | null
          plan?: Database["public"]["Enums"]["tutor_plan"]
          plan_renews_at?: string | null
          rank_score?: number
          rating_avg?: number | null
          rating_count?: number
          slot_step_min?: number
          slug?: string
          status?: Database["public"]["Enums"]["tutor_status"]
          stripe_account_id?: string | null
          stripe_requirements?: string[]
          terms_accepted_at?: string | null
          travel_radius_km?: number | null
          trial_price_pct?: number | null
          updated_at?: string
          vacation_mode?: boolean
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tutors_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      verifications: {
        Row: {
          document_path: string | null
          id_verified: boolean
          register_check_at: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["verification_status"]
          submitted_at: string | null
          tutor_id: string
          updated_at: string
        }
        Insert: {
          document_path?: string | null
          id_verified?: boolean
          register_check_at?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["verification_status"]
          submitted_at?: string | null
          tutor_id: string
          updated_at?: string
        }
        Update: {
          document_path?: string | null
          id_verified?: boolean
          register_check_at?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["verification_status"]
          submitted_at?: string | null
          tutor_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "verifications_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verifications_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: true
            referencedRelation: "public_tutors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verifications_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: true
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet_entries: {
        Row: {
          amount: number
          created_at: string
          id: number
          kind: Database["public"]["Enums"]["wallet_entry_kind"]
          lesson_id: string | null
          note: string | null
          payer_id: string
          source_payment_id: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          id?: never
          kind: Database["public"]["Enums"]["wallet_entry_kind"]
          lesson_id?: string | null
          note?: string | null
          payer_id: string
          source_payment_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          id?: never
          kind?: Database["public"]["Enums"]["wallet_entry_kind"]
          lesson_id?: string | null
          note?: string | null
          payer_id?: string
          source_payment_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wallet_entries_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_entries_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_entries_source_payment_id_fkey"
            columns: ["source_payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      public_tutors: {
        Row: {
          bio: string | null
          cancellation_window_h: number | null
          city: string | null
          created_at: string | null
          display_name: string | null
          district: string | null
          education: string | null
          experience: string | null
          id: string | null
          is_super: boolean | null
          is_verified: boolean | null
          lat_approx: number | null
          lng_approx: number | null
          payouts_enabled: boolean | null
          photo_url: string | null
          plan: Database["public"]["Enums"]["tutor_plan"] | null
          rank_score: number | null
          rating_avg: number | null
          rating_count: number | null
          slug: string | null
          travel_radius_km: number | null
          trial_price_pct: number | null
          vacation_mode: boolean | null
          video_url: string | null
        }
        Insert: {
          bio?: string | null
          cancellation_window_h?: number | null
          city?: string | null
          created_at?: string | null
          display_name?: string | null
          district?: string | null
          education?: string | null
          experience?: string | null
          id?: string | null
          is_super?: boolean | null
          is_verified?: boolean | null
          lat_approx?: never
          lng_approx?: never
          payouts_enabled?: boolean | null
          photo_url?: string | null
          plan?: Database["public"]["Enums"]["tutor_plan"] | null
          rank_score?: number | null
          rating_avg?: number | null
          rating_count?: number | null
          slug?: string | null
          travel_radius_km?: number | null
          trial_price_pct?: number | null
          vacation_mode?: boolean | null
          video_url?: string | null
        }
        Update: {
          bio?: string | null
          cancellation_window_h?: number | null
          city?: string | null
          created_at?: string | null
          display_name?: string | null
          district?: string | null
          education?: string | null
          experience?: string | null
          id?: string | null
          is_super?: boolean | null
          is_verified?: boolean | null
          lat_approx?: never
          lng_approx?: never
          payouts_enabled?: boolean | null
          photo_url?: string | null
          plan?: Database["public"]["Enums"]["tutor_plan"] | null
          rank_score?: number | null
          rating_avg?: number | null
          rating_count?: number | null
          slug?: string | null
          travel_radius_km?: number | null
          trial_price_pct?: number | null
          vacation_mode?: boolean | null
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tutors_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_invite: {
        Args: { p_code: string; p_payer_id: string; p_student_id: string }
        Returns: {
          outcome: string
          tutor_id: string
        }[]
      }
      account_deletion_blockers: {
        Args: { p_user_id: string }
        Returns: string[]
      }
      accounts_due_for_anonymization: { Args: never; Returns: string[] }
      admin_set_lesson_status: {
        Args: {
          p_admin_id: string
          p_comment: string
          p_lesson_id: string
          p_to: Database["public"]["Enums"]["lesson_status"]
        }
        Returns: {
          address: string | null
          booking_id: string
          cancelled_at: string | null
          cancelled_by: string | null
          completion_reason:
            | Database["public"]["Enums"]["completion_reason"]
            | null
          created_at: string
          ends_at: string
          hold_expires_at: string | null
          id: string
          meeting_url: string | null
          mode: Database["public"]["Enums"]["lesson_mode"]
          number: number
          package_purchase_id: string | null
          payment_id: string | null
          platform_fee: number | null
          price: number
          starts_at: string
          status: Database["public"]["Enums"]["lesson_status"]
          student_id: string
          transfer_id: string | null
          tutor_id: string
          tutor_net: number | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "lessons"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_stats: { Args: { p_from: string; p_to: string }; Returns: Json }
      anonymize_account: { Args: { p_user_id: string }; Returns: string[] }
      app_cron_http_recent: {
        Args: { p_limit?: number }
        Returns: {
          content: string
          created: string
          error_msg: string
          status_code: number
        }[]
      }
      app_cron_status: {
        Args: never
        Returns: {
          active: boolean
          jobname: string
          last_message: string
          last_run: string
          last_status: string
          schedule: string
        }[]
      }
      auto_complete_lessons: { Args: never; Returns: number }
      book_from_package: {
        Args: {
          p_address: string
          p_mode: Database["public"]["Enums"]["lesson_mode"]
          p_package_id: string
          p_payer_id: string
          p_starts_at: string
        }
        Returns: string
      }
      can_view_lesson: { Args: { p_lesson_id: string }; Returns: boolean }
      cancel_account_deletion: {
        Args: { p_user_id: string }
        Returns: string[]
      }
      cancel_lesson: {
        Args: {
          p_actor_id: string
          p_by: string
          p_lesson_id: string
          p_outcome: string
          p_reason?: string
        }
        Returns: {
          address: string | null
          booking_id: string
          cancelled_at: string | null
          cancelled_by: string | null
          completion_reason:
            | Database["public"]["Enums"]["completion_reason"]
            | null
          created_at: string
          ends_at: string
          hold_expires_at: string | null
          id: string
          meeting_url: string | null
          mode: Database["public"]["Enums"]["lesson_mode"]
          number: number
          package_purchase_id: string | null
          payment_id: string | null
          platform_fee: number | null
          price: number
          starts_at: string
          status: Database["public"]["Enums"]["lesson_status"]
          student_id: string
          transfer_id: string | null
          tutor_id: string
          tutor_net: number | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "lessons"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cleanup_rate_limits: { Args: never; Returns: number }
      complete_signup: {
        Args: {
          p_full_name: string
          p_marketing: boolean
          p_role: Database["public"]["Enums"]["user_role"]
          p_user_id: string
        }
        Returns: undefined
      }
      compute_platform_fee: {
        Args: {
          p_plan: Database["public"]["Enums"]["tutor_plan"]
          p_price: number
          p_source: Database["public"]["Enums"]["student_source"]
        }
        Returns: number
      }
      configure_app_cron: {
        Args: { p_app_url: string; p_secret: string }
        Returns: string[]
      }
      confirm_booking_payment: {
        Args: {
          p_amount: number
          p_booking_id: string
          p_charge_id: string
          p_method: string
          p_payment_intent_id: string
          p_payment_method_id?: string
          p_session_id: string
        }
        Returns: {
          lesson_id: string
          outcome: string
        }[]
      }
      confirm_lesson_payment: {
        Args: {
          p_amount: number
          p_charge_id: string
          p_lesson_id: string
          p_method: string
          p_payment_intent_id: string
          p_session_id?: string
        }
        Returns: string
      }
      conversation_partner_names: {
        Args: never
        Returns: {
          conversation_id: string
          first_name: string
          parent_id: string
        }[]
      }
      create_booking_hold: {
        Args: {
          p_address: string
          p_confirm_now?: boolean
          p_duration_min: number
          p_hold_minutes: number
          p_mode: Database["public"]["Enums"]["lesson_mode"]
          p_notes: string
          p_offering_id: string
          p_payer_id: string
          p_platform_fee: number
          p_price: number
          p_starts_at: string
          p_student_id: string
          p_tutor_net: number
          p_type: Database["public"]["Enums"]["booking_type"]
        }
        Returns: {
          booking_id: string
          lesson_id: string
          payment_id: string
        }[]
      }
      create_direct_booking: {
        Args: {
          p_address: string
          p_duration_min: number
          p_mode: Database["public"]["Enums"]["lesson_mode"]
          p_notes: string
          p_offering_id: string
          p_payer_id: string
          p_price: number
          p_starts_at: string
          p_student_id: string
          p_type: Database["public"]["Enums"]["booking_type"]
        }
        Returns: {
          booking_id: string
          lesson_id: string
        }[]
      }
      create_lesson_payment: { Args: { p_lesson_id: string }; Returns: string }
      create_package_hold: {
        Args: {
          p_address: string
          p_amount: number
          p_duration_min: number
          p_hold_minutes: number
          p_lessons_total: number
          p_mode: Database["public"]["Enums"]["lesson_mode"]
          p_notes: string
          p_offering_id: string
          p_payer_id: string
          p_starts_at: string
          p_student_id: string
        }
        Returns: {
          booking_id: string
          lesson_id: string
          package_id: string
          payment_id: string
        }[]
      }
      create_series_hold: {
        Args: {
          p_address: string
          p_duration_min: number
          p_hold_minutes: number
          p_mode: Database["public"]["Enums"]["lesson_mode"]
          p_notes: string
          p_offering_id: string
          p_payer_id: string
          p_price: number
          p_series_payment: Database["public"]["Enums"]["series_payment"]
          p_starts: string[]
          p_student_id: string
        }
        Returns: {
          booking_id: string
          lesson_ids: string[]
          payment_id: string
        }[]
      }
      current_user_role: {
        Args: never
        Returns: Database["public"]["Enums"]["user_role"]
      }
      day_part_range: {
        Args: { p_part: string }
        Returns: Record<string, unknown>
      }
      decide_reschedule: {
        Args: { p_accept: boolean; p_actor_id: string; p_request_id: string }
        Returns: {
          address: string | null
          booking_id: string
          cancelled_at: string | null
          cancelled_by: string | null
          completion_reason:
            | Database["public"]["Enums"]["completion_reason"]
            | null
          created_at: string
          ends_at: string
          hold_expires_at: string | null
          id: string
          meeting_url: string | null
          mode: Database["public"]["Enums"]["lesson_mode"]
          number: number
          package_purchase_id: string | null
          payment_id: string | null
          platform_fee: number | null
          price: number
          starts_at: string
          status: Database["public"]["Enums"]["lesson_status"]
          student_id: string
          transfer_id: string | null
          tutor_id: string
          tutor_net: number | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "lessons"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      decide_verification: {
        Args: {
          p_admin_id: string
          p_decision: Database["public"]["Enums"]["verification_status"]
          p_note?: string
          p_tutor_id: string
        }
        Returns: undefined
      }
      distance_km: {
        Args: { p_lat1: number; p_lat2: number; p_lng1: number; p_lng2: number }
        Returns: number
      }
      enqueue_notification: {
        Args: {
          p_dedupe_key: string
          p_payload: Json
          p_scheduled_for?: string
          p_type: string
          p_user_id: string
        }
        Returns: undefined
      }
      enqueue_time_based_notifications: { Args: never; Returns: number }
      expire_stale_holds: { Args: { p_tutor_id?: string }; Returns: number }
      expire_unpaid_scheduled: { Args: never; Returns: number }
      propose_standing_slot: {
        Args: {
          p_tutor_id: string
          p_student_id: string
          p_offering_id: string
          p_weekday: number
          p_start_time: string
          p_duration_min: number
          p_mode: Database["public"]["Enums"]["lesson_mode"]
          p_address: string
          p_first_date: string
          p_note: string
        }
        Returns: string
      }
      attach_standing_booking: {
        Args: { p_slot_id: string; p_payer_id: string; p_booking_id: string; p_auto_charge: boolean }
        Returns: undefined
      }
      extend_standing_slot: { Args: { p_slot_id: string }; Returns: number }
      extend_standing_slots: { Args: never; Returns: number }
      update_standing_slot: {
        Args: { p_slot_id: string; p_actor: string; p_weekday: number; p_start_time: string; p_from: string }
        Returns: undefined
      }
      skip_standing_lesson: { Args: { p_lesson_id: string; p_actor: string }; Returns: undefined }
      end_standing_slot: { Args: { p_slot_id: string; p_actor: string }; Returns: undefined }
      extend_booking_hold: {
        Args: { p_booking_id: string; p_hours: number }
        Returns: undefined
      }
      fail_booking_payment: {
        Args: { p_booking_id: string; p_reason: string }
        Returns: undefined
      }
      fail_lesson_payment: { Args: { p_lesson_id: string }; Returns: undefined }
      finalize_confirmed_lesson: {
        Args: { p_lesson_id: string }
        Returns: undefined
      }
      find_contact_info: { Args: { p_text: string }; Returns: string }
      get_or_create_conversation: {
        Args: { p_payer_id: string; p_tutor_id: string }
        Returns: string
      }
      has_paid_lesson: {
        Args: { p_payer_id: string; p_tutor_id: string }
        Returns: boolean
      }
      hit_rate_limit: {
        Args: { p_key: string; p_limit: number; p_window_seconds: number }
        Returns: boolean
      }
      is_active_tutor: { Args: { p_tutor_id: string }; Returns: boolean }
      is_admin: { Args: never; Returns: boolean }
      is_lesson_tutor: { Args: { p_lesson_id: string }; Returns: boolean }
      is_payer_of_student: { Args: { p_student_id: string }; Returns: boolean }
      is_student_user: { Args: { p_student_id: string }; Returns: boolean }
      lesson_transition_allowed: {
        Args: {
          p_from: Database["public"]["Enums"]["lesson_status"]
          p_to: Database["public"]["Enums"]["lesson_status"]
        }
        Returns: boolean
      }
      mark_conversation_read: {
        Args: { p_conversation_id: string; p_user_id: string }
        Returns: undefined
      }
      mark_lesson_outcome: {
        Args: {
          p_actor_id: string
          p_lesson_id: string
          p_outcome: Database["public"]["Enums"]["completion_reason"]
        }
        Returns: {
          address: string | null
          booking_id: string
          cancelled_at: string | null
          cancelled_by: string | null
          completion_reason:
            | Database["public"]["Enums"]["completion_reason"]
            | null
          created_at: string
          ends_at: string
          hold_expires_at: string | null
          id: string
          meeting_url: string | null
          mode: Database["public"]["Enums"]["lesson_mode"]
          number: number
          package_purchase_id: string | null
          payment_id: string | null
          platform_fee: number | null
          price: number
          starts_at: string
          status: Database["public"]["Enums"]["lesson_status"]
          student_id: string
          transfer_id: string | null
          tutor_id: string
          tutor_net: number | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "lessons"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mark_notification_sent: {
        Args: { p_error?: string; p_id: string; p_via: string }
        Returns: undefined
      }
      notifications_due: {
        Args: { p_limit?: number }
        Returns: {
          id: string
          payload: Json
          type: string
          user_id: string
        }[]
      }
      offering_price_60: {
        Args: {
          p_offering: Database["public"]["Tables"]["tutor_offerings"]["Row"]
        }
        Returns: number
      }
      open_dispute: {
        Args: {
          p_actor_id: string
          p_description: string
          p_lesson_id: string
          p_reason: string
        }
        Returns: string
      }
      package_lesson_price: { Args: { p_package_id: string }; Returns: number }
      packages_to_expire: {
        Args: never
        Returns: {
          package_id: string
          payment_id: string
          payment_intent_id: string
          refund_amount: number
        }[]
      }
      payouts_due: {
        Args: { p_limit?: number }
        Returns: {
          booking_id: string
          charge_id: string
          lesson_id: string
          ready: boolean
          stripe_account_id: string
          tutor_id: string
          tutor_net: number
        }[]
      }
      post_message: {
        Args: {
          p_attachments?: Json
          p_body: string
          p_conversation_id: string
          p_masked: boolean
          p_sender_id: string
        }
        Returns: string
      }
      public_display_name: { Args: { p_full_name: string }; Returns: string }
      recompute_rank_scores: { Args: never; Returns: number }
      record_package_expiry: {
        Args: {
          p_package_id: string
          p_refund_amount: number
          p_stripe_refund_id: string
        }
        Returns: undefined
      }
      record_payout: {
        Args: {
          p_amount: number
          p_lesson_id: string
          p_stripe_transfer_id: string
        }
        Returns: {
          address: string | null
          booking_id: string
          cancelled_at: string | null
          cancelled_by: string | null
          completion_reason:
            | Database["public"]["Enums"]["completion_reason"]
            | null
          created_at: string
          ends_at: string
          hold_expires_at: string | null
          id: string
          meeting_url: string | null
          mode: Database["public"]["Enums"]["lesson_mode"]
          number: number
          package_purchase_id: string | null
          payment_id: string | null
          platform_fee: number | null
          price: number
          starts_at: string
          status: Database["public"]["Enums"]["lesson_status"]
          student_id: string
          transfer_id: string | null
          tutor_id: string
          tutor_net: number | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "lessons"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      replace_external_busy: {
        Args: { p_busy: Json; p_calendar_id: string; p_error?: string }
        Returns: number
      }
      report_message: {
        Args: { p_message_id: string; p_user_id: string }
        Returns: undefined
      }
      report_review: {
        Args: { p_review_id: string; p_user_id: string }
        Returns: undefined
      }
      request_account_deletion: {
        Args: { p_user_id: string }
        Returns: string[]
      }
      request_reschedule: {
        Args: {
          p_actor_id: string
          p_lesson_id: string
          p_message: string
          p_new_starts_at: string
        }
        Returns: string
      }
      resolve_dispute: {
        Args: {
          p_admin_id: string
          p_decision: string
          p_dispute_id: string
          p_note: string
          p_refund_amount: number
          p_stripe_transfer_id: string
          p_transfer_amount: number
        }
        Returns: {
          address: string | null
          booking_id: string
          cancelled_at: string | null
          cancelled_by: string | null
          completion_reason:
            | Database["public"]["Enums"]["completion_reason"]
            | null
          created_at: string
          ends_at: string
          hold_expires_at: string | null
          id: string
          meeting_url: string | null
          mode: Database["public"]["Enums"]["lesson_mode"]
          number: number
          package_purchase_id: string | null
          payment_id: string | null
          platform_fee: number | null
          price: number
          starts_at: string
          status: Database["public"]["Enums"]["lesson_status"]
          student_id: string
          transfer_id: string | null
          tutor_id: string
          tutor_net: number | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "lessons"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      scheduled_lessons_due: {
        Args: { p_within_hours: number }
        Returns: {
          amount: number
          booking_id: string
          customer_id: string
          lesson_id: string
          payment_method_id: string
        }[]
      }
      search_tutors: {
        Args: {
          p_city?: string
          p_day_parts?: string[]
          p_district?: string
          p_lat?: number
          p_level?: Database["public"]["Enums"]["student_level"]
          p_limit?: number
          p_lng?: number
          p_min_rating?: number
          p_mode?: Database["public"]["Enums"]["lesson_mode"]
          p_offset?: number
          p_price_max?: number
          p_query?: string
          p_radius_km?: number
          p_sort?: string
          p_subject?: string
          p_trial?: boolean
          p_verified?: boolean
          p_weekdays?: number[]
        }
        Returns: {
          city: string
          display_name: string
          distance_km: number
          district: string
          id: string
          is_super: boolean
          is_verified: boolean
          modes: Database["public"]["Enums"]["lesson_mode"][]
          photo_url: string
          plan: Database["public"]["Enums"]["tutor_plan"]
          price_from: number
          rating_avg: number
          rating_count: number
          slug: string
          subjects: string[]
          total_count: number
          trial_price_pct: number
        }[]
      }
      setting_int: {
        Args: { p_default: number; p_key: string }
        Returns: number
      }
      slot_inputs: {
        Args: { p_from: string; p_to: string; p_tutor_id: string }
        Returns: Json
      }
      slugify: { Args: { p_text: string }; Returns: string }
      submit_review: {
        Args: {
          p_author_id: string
          p_lesson_id: string
          p_rating: number
          p_text: string
        }
        Returns: string
      }
      submit_verification: {
        Args: { p_document_path: string; p_tutor_id: string }
        Returns: undefined
      }
      transition_lesson: {
        Args: {
          p_actor_id: string
          p_completion_reason?: Database["public"]["Enums"]["completion_reason"]
          p_force?: boolean
          p_lesson_id: string
          p_reason?: string
          p_to: Database["public"]["Enums"]["lesson_status"]
        }
        Returns: {
          address: string | null
          booking_id: string
          cancelled_at: string | null
          cancelled_by: string | null
          completion_reason:
            | Database["public"]["Enums"]["completion_reason"]
            | null
          created_at: string
          ends_at: string
          hold_expires_at: string | null
          id: string
          meeting_url: string | null
          mode: Database["public"]["Enums"]["lesson_mode"]
          number: number
          package_purchase_id: string | null
          payment_id: string | null
          platform_fee: number | null
          price: number
          starts_at: string
          status: Database["public"]["Enums"]["lesson_status"]
          student_id: string
          transfer_id: string | null
          tutor_id: string
          tutor_net: number | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "lessons"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      tutor_availability_summary: {
        Args: { p_tutor_id: string }
        Returns: {
          popoludnie: boolean
          rano: boolean
          weekday: number
          wieczor: boolean
        }[]
      }
      tutor_has_student: { Args: { p_student_id: string }; Returns: boolean }
      unique_tutor_slug: { Args: { p_full_name: string }; Returns: string }
      wallet_balance: { Args: { p_payer_id: string }; Returns: number }
      wallet_cashout_sources: {
        Args: { p_payer_id: string }
        Returns: {
          payment_id: string
          refundable: number
          stripe_payment_intent_id: string
        }[]
      }
      wallet_credit_lesson: {
        Args: { p_amount: number; p_lesson_id: string; p_note?: string }
        Returns: number
      }
      wallet_pay_booking: {
        Args: { p_booking_id: string; p_payer_id: string }
        Returns: {
          lesson_id: string
          outcome: string
        }[]
      }
      wallet_pay_lesson: {
        Args: { p_lesson_id: string; p_payer_id: string }
        Returns: string
      }
      wallet_record_cashout: {
        Args: {
          p_amount: number
          p_payer_id: string
          p_payment_id: string
          p_stripe_refund_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      availability_exception_type: "blocked" | "extra"
      booking_status:
        | "pending"
        | "confirmed"
        | "cancelled"
        | "expired"
        | "completed"
      booking_type: "single" | "trial" | "series" | "package"
      completion_reason: "attended" | "auto" | "late_cancel" | "student_no_show"
      dispute_status: "open" | "refund" | "partial" | "payout"
      lesson_mode: "online" | "at_tutor" | "at_student"
      lesson_status:
        | "held"
        | "scheduled"
        | "confirmed"
        | "expired"
        | "cancelled"
        | "completed"
        | "disputed"
        | "paid_out"
        | "refunded"
      notification_channel: "email" | "push" | "sms" | "in_app"
      payment_status:
        | "pending"
        | "succeeded"
        | "failed"
        | "refunded"
        | "partially_refunded"
      reschedule_status: "pending" | "accepted" | "declined" | "cancelled"
      series_payment: "upfront" | "weekly"
      student_level:
        | "kl_1_3"
        | "kl_4_8"
        | "egzamin_8"
        | "liceum"
        | "matura_podst"
        | "matura_rozsz"
        | "studia"
        | "dorosli"
      standing_status: "proposed" | "active" | "ended"
      student_source: "marketplace" | "own"
      transfer_status: "pending" | "paid" | "reversed" | "failed"
      tutor_plan: "free" | "pro"
      tutor_status: "draft" | "pending" | "active" | "suspended"
      user_role:
        | "parent"
        | "adult_student"
        | "student_minor"
        | "tutor"
        | "admin"
      verification_status:
        | "none"
        | "submitted"
        | "approved"
        | "rejected"
        | "needs_changes"
      wallet_entry_kind:
        | "refund_credit"
        | "lesson_payment"
        | "cashout"
        | "adjustment"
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
      availability_exception_type: ["blocked", "extra"],
      booking_status: [
        "pending",
        "confirmed",
        "cancelled",
        "expired",
        "completed",
      ],
      booking_type: ["single", "trial", "series", "package"],
      completion_reason: ["attended", "auto", "late_cancel", "student_no_show"],
      dispute_status: ["open", "refund", "partial", "payout"],
      lesson_mode: ["online", "at_tutor", "at_student"],
      lesson_status: [
        "held",
        "scheduled",
        "confirmed",
        "expired",
        "cancelled",
        "completed",
        "disputed",
        "paid_out",
        "refunded",
      ],
      notification_channel: ["email", "push", "sms", "in_app"],
      payment_status: [
        "pending",
        "succeeded",
        "failed",
        "refunded",
        "partially_refunded",
      ],
      reschedule_status: ["pending", "accepted", "declined", "cancelled"],
      series_payment: ["upfront", "weekly"],
      student_level: [
        "kl_1_3",
        "kl_4_8",
        "egzamin_8",
        "liceum",
        "matura_podst",
        "matura_rozsz",
        "studia",
        "dorosli",
      ],
      standing_status: ["proposed", "active", "ended"],
      student_source: ["marketplace", "own"],
      transfer_status: ["pending", "paid", "reversed", "failed"],
      tutor_plan: ["free", "pro"],
      tutor_status: ["draft", "pending", "active", "suspended"],
      user_role: ["parent", "adult_student", "student_minor", "tutor", "admin"],
      verification_status: [
        "none",
        "submitted",
        "approved",
        "rejected",
        "needs_changes",
      ],
      wallet_entry_kind: [
        "refund_credit",
        "lesson_payment",
        "cashout",
        "adjustment",
      ],
    },
  },
} as const
