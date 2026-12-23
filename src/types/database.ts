/**
 * Generated from Supabase project via MCP generate_typescript_types.
 * Regenerate with: supabase gen types typescript --linked
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '14.5';
  };
  public: {
    Tables: {
      chunks: {
        Row: {
          content: string;
          created_at: string;
          document_id: string;
          embedding: string | null;
          id: string;
          metadata: Json;
        };
        Insert: {
          content: string;
          created_at?: string;
          document_id: string;
          embedding?: string | null;
          id?: string;
          metadata?: Json;
        };
        Update: {
          content?: string;
          created_at?: string;
          document_id?: string;
          embedding?: string | null;
          id?: string;
          metadata?: Json;
        };
        Relationships: [
          {
            foreignKeyName: 'chunks_document_id_fkey';
            columns: ['document_id'];
            isOneToOne: false;
            referencedRelation: 'documents';
            referencedColumns: ['id'];
          },
        ];
      };
      conversations: {
        Row: {
          created_at: string;
          hidden_at: string | null;
          hidden_by: string | null;
          id: string;
          moderation_note: string | null;
          rag_document_ids: string[] | null;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          hidden_at?: string | null;
          hidden_by?: string | null;
          id?: string;
          moderation_note?: string | null;
          rag_document_ids?: string[] | null;
          title?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          hidden_at?: string | null;
          hidden_by?: string | null;
          id?: string;
          moderation_note?: string | null;
          rag_document_ids?: string[] | null;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      subscriptions: {
        Row: {
          billing_period: BillingPeriod | null;
          created_at: string;
          current_period_end: string | null;
          plan: AppPlan;
          source: SubscriptionSource;
          status: string;
          stripe_customer_id: string | null;
          stripe_subscription_id: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          billing_period?: BillingPeriod | null;
          created_at?: string;
          current_period_end?: string | null;
          plan?: AppPlan;
          source?: SubscriptionSource;
          status?: string;
          stripe_customer_id?: string | null;
          stripe_subscription_id?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          billing_period?: BillingPeriod | null;
          created_at?: string;
          current_period_end?: string | null;
          plan?: AppPlan;
          source?: SubscriptionSource;
          status?: string;
          stripe_customer_id?: string | null;
          stripe_subscription_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      admin_audit_log: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          id: string;
          metadata: Json;
          target_id: string | null;
          target_type: string | null;
        };
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          id?: string;
          metadata?: Json;
          target_id?: string | null;
          target_type?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          id?: string;
          metadata?: Json;
          target_id?: string | null;
          target_type?: string | null;
        };
        Relationships: [];
      };
      announcements: {
        Row: {
          active: boolean;
          audience: AnnouncementAudience;
          body: string;
          channel: AnnouncementChannel;
          created_at: string;
          created_by: string | null;
          ends_at: string | null;
          id: string;
          starts_at: string | null;
          title: string;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          audience?: AnnouncementAudience;
          body?: string;
          channel?: AnnouncementChannel;
          created_at?: string;
          created_by?: string | null;
          ends_at?: string | null;
          id?: string;
          starts_at?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          audience?: AnnouncementAudience;
          body?: string;
          channel?: AnnouncementChannel;
          created_at?: string;
          created_by?: string | null;
          ends_at?: string | null;
          id?: string;
          starts_at?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      documents: {
        Row: {
          created_at: string;
          file_size: number | null;
          filename: string;
          id: string;
          is_curriculum: boolean;
          mime_type: string | null;
          storage_path: string;
          subject: string | null;
          user_id: string | null;
        };
        Insert: {
          created_at?: string;
          file_size?: number | null;
          filename: string;
          id?: string;
          is_curriculum?: boolean;
          mime_type?: string | null;
          storage_path: string;
          subject?: string | null;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          file_size?: number | null;
          filename?: string;
          id?: string;
          is_curriculum?: boolean;
          mime_type?: string | null;
          storage_path?: string;
          subject?: string | null;
          user_id?: string | null;
        };
        Relationships: [];
      };
      edge_secrets: {
        Row: {
          name: string;
          updated_at: string;
          value: string;
        };
        Insert: {
          name: string;
          updated_at?: string;
          value: string;
        };
        Update: {
          name?: string;
          updated_at?: string;
          value?: string;
        };
        Relationships: [];
      };
      messages: {
        Row: {
          attachments: Json;
          content: string;
          conversation_id: string;
          created_at: string;
          id: string;
          role: string;
          sources: Json | null;
          user_id: string;
        };
        Insert: {
          attachments?: Json;
          content: string;
          conversation_id: string;
          created_at?: string;
          id?: string;
          role: string;
          sources?: Json | null;
          user_id: string;
        };
        Update: {
          attachments?: Json;
          content?: string;
          conversation_id?: string;
          created_at?: string;
          id?: string;
          role?: string;
          sources?: Json | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'messages_conversation_id_fkey';
            columns: ['conversation_id'];
            isOneToOne: false;
            referencedRelation: 'conversations';
            referencedColumns: ['id'];
          },
        ];
      };
      rag_messages: {
        Row: {
          content: string;
          created_at: string;
          id: string;
          role: string;
          session_id: string;
          sources: Json | null;
          user_id: string;
        };
        Insert: {
          content: string;
          created_at?: string;
          id?: string;
          role: string;
          session_id: string;
          sources?: Json | null;
          user_id: string;
        };
        Update: {
          content?: string;
          created_at?: string;
          id?: string;
          role?: string;
          session_id?: string;
          sources?: Json | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'rag_messages_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'rag_sessions';
            referencedColumns: ['id'];
          },
        ];
      };
      rag_sessions: {
        Row: {
          created_at: string;
          id: string;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          title?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      usage_log: {
        Row: {
          completion_tokens: number;
          created_at: string;
          error_code: string | null;
          feature: string | null;
          id: string;
          kind: string;
          model: string;
          ok: boolean;
          prompt_tokens: number;
          provider_slug: string | null;
          user_id: string;
        };
        Insert: {
          completion_tokens?: number;
          created_at?: string;
          error_code?: string | null;
          feature?: string | null;
          id?: string;
          kind?: string;
          model: string;
          ok?: boolean;
          prompt_tokens?: number;
          provider_slug?: string | null;
          user_id: string;
        };
        Update: {
          completion_tokens?: number;
          created_at?: string;
          error_code?: string | null;
          feature?: string | null;
          id?: string;
          kind?: string;
          model?: string;
          ok?: boolean;
          prompt_tokens?: number;
          provider_slug?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      user_sidebar_org: {
        Row: {
          folder_by_conversation_id: Json;
          folders: Json;
          pinned_ids: Json;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          folder_by_conversation_id?: Json;
          folders?: Json;
          pinned_ids?: Json;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          folder_by_conversation_id?: Json;
          folders?: Json;
          pinned_ids?: Json;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      app_config: {
        Row: {
          key: string;
          value: Json;
          updated_at: string;
        };
        Insert: {
          key: string;
          value: Json;
          updated_at?: string;
        };
        Update: {
          key?: string;
          value?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          user_id: string;
          role: AppRole;
          is_disabled: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          role?: AppRole;
          is_disabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          role?: AppRole;
          is_disabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_roles_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      search_chunks: {
        Args: {
          match_count?: number;
          match_threshold?: number;
          p_subject?: string;
          p_user_id?: string;
          query_embedding: string;
        };
        Returns: {
          content: string;
          document_id: string;
          filename: string;
          id: string;
          metadata: Json;
          similarity: number;
        }[];
      };
      update_user_role: {
        Args: { p_user_id: string; p_role: AppRole };
        Returns: void;
      };
      admin_message_counts: {
        Args: { days_back?: number };
        Returns: { day: string; total: number }[];
      };
      admin_role_counts: {
        Args: Record<string, never>;
        Returns: { role: AppRole; total: number }[];
      };
      admin_list_users: {
        Args: {
          p_limit?: number;
          p_offset?: number;
          p_search?: string | null;
          p_role?: AppRole | null;
          p_plan?: AppPlan | null;
          p_disabled?: boolean | null;
        };
        Returns: {
          user_id: string;
          email: string;
          full_name: string | null;
          role: AppRole;
          is_disabled: boolean;
          plan: AppPlan;
          plan_source: SubscriptionSource | null;
          plan_status: string;
          credit_balance: number;
          created_at: string;
          last_sign_in_at: string | null;
          total_count: number;
        }[];
      };
      admin_prepare_user_delete: {
        Args: { p_user_id: string };
        Returns: string;
      };
      admin_set_user_disabled: {
        Args: { p_user_id: string; p_disabled: boolean };
        Returns: void;
      };
      admin_check_user_status: {
        Args: { p_user_id?: string };
        Returns: { role: AppRole; is_disabled: boolean };
      };
      admin_usage_summary: {
        Args: { days_back?: number };
        Returns: {
          total_prompt_tokens: number;
          total_completion_tokens: number;
          by_model: {
            model: string;
            prompt_tokens: number;
            completion_tokens: number;
            calls: number;
          }[];
          top_users: {
            email: string;
            prompt_tokens: number;
            completion_tokens: number;
            calls: number;
          }[];
          by_kind: {
            kind: string;
            calls: number;
            prompt_tokens: number;
            completion_tokens: number;
          }[];
        };
      };
      admin_provider_observability: {
        Args: { days_back?: number };
        Returns: {
          provider_id: string;
          slug: string;
          name: string;
          calls: number;
          errors: number;
          error_rate: number;
          prompt_tokens: number;
          completion_tokens: number;
        }[];
      };
      admin_list_conversations: {
        Args: {
          p_limit?: number;
          p_offset?: number;
          p_search?: string | null;
          p_hidden_only?: boolean | null;
        };
        Returns: {
          id: string;
          title: string;
          user_email: string;
          user_id: string;
          message_count: number;
          hidden_at: string | null;
          moderation_note: string | null;
          updated_at: string;
          created_at: string;
          total_count: number;
        }[];
      };
      admin_user_profile: {
        Args: { p_user_id: string };
        Returns: Json;
      };
      admin_set_user_plan: {
        Args: { p_user_id: string; p_plan: AppPlan };
        Returns: void;
      };
      admin_moderate_conversation: {
        Args: { p_conversation_id: string; p_action: string; p_note?: string | null };
        Returns: void;
      };
      admin_list_audit: {
        Args: {
          p_limit?: number;
          p_offset?: number;
          p_action?: string | null;
          p_search?: string | null;
          p_target_type?: string | null;
          p_target_id?: string | null;
        };
        Returns: {
          id: string;
          actor_id: string | null;
          actor_email: string | null;
          action: string;
          target_type: string | null;
          target_id: string | null;
          metadata: Json;
          created_at: string;
          total_count: number;
        }[];
      };
      admin_list_announcements: {
        Args: Record<string, never>;
        Returns: Database['public']['Tables']['announcements']['Row'][];
      };
      admin_upsert_announcement: {
        Args: {
          p_id?: string | null;
          p_title?: string;
          p_body?: string;
          p_audience?: AnnouncementAudience;
          p_active?: boolean;
          p_starts_at?: string | null;
          p_ends_at?: string | null;
          p_channel?: AnnouncementChannel;
        };
        Returns: string;
      };
      admin_delete_announcement: {
        Args: { p_id: string };
        Returns: void;
      };
      admin_list_subscriptions: {
        Args: {
          p_limit?: number;
          p_offset?: number;
          p_plan?: AppPlan | null;
          p_search?: string | null;
        };
        Returns: {
          user_id: string;
          email: string;
          plan: AppPlan;
          effective_plan: AppPlan;
          status: string;
          source: SubscriptionSource;
          billing_period: BillingPeriod | null;
          current_period_end: string | null;
          stripe_customer_id: string | null;
          updated_at: string;
          total_count: number;
        }[];
      };
      admin_record_invite: {
        Args: { p_email: string };
        Returns: void;
      };
      get_my_entitlements: {
        Args: Record<string, never>;
        Returns: Json;
      };
      get_entitlements_for: {
        Args: { p_user_id: string };
        Returns: Json;
      };
      effective_plan: {
        Args: { p_user_id: string };
        Returns: AppPlan;
      };
      upsert_subscription_from_stripe: {
        Args: {
          p_user_id: string;
          p_plan: AppPlan;
          p_status: string;
          p_billing_period: BillingPeriod;
          p_stripe_customer_id: string;
          p_stripe_subscription_id: string;
          p_current_period_end: string;
        };
        Returns: void;
      };
      touch_stripe_customer: {
        Args: { p_user_id: string; p_stripe_customer_id: string };
        Returns: void;
      };
      admin_conversation_messages: {
        Args: { p_conversation_id: string };
        Returns: { id: string; role: string; content: string; created_at: string }[];
      };
      admin_recent_activity: {
        Args: { p_limit?: number };
        Returns: {
          event_type: string;
          label: string;
          detail: string;
          occurred_at: string;
        }[];
      };
      admin_get_config: {
        Args: Record<string, never>;
        Returns: Json;
      };
      admin_set_config: {
        Args: { p_key: string; p_value: Json };
        Returns: void;
      };
      is_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      admin_has_permission: { Args: { p_permission: string }; Returns: boolean };
      admin_my_permissions: { Args: Record<string, never>; Returns: string[] };
      admin_list_credits: {
        Args: { p_limit?: number; p_offset?: number; p_search?: string | null };
        Returns: {
          user_id: string;
          email: string;
          full_name: string | null;
          balance: number;
          updated_at: string;
          total_count: number;
        }[];
      };
      admin_adjust_credits: {
        Args: {
          p_user_id: string;
          p_amount: number;
          p_kind: CreditEntryKind;
          p_reason?: string;
          p_ref_type?: string | null;
          p_ref_id?: string | null;
        };
        Returns: number;
      };
      admin_list_credit_ledger: {
        Args: { p_user_id: string; p_limit?: number };
        Returns: {
          id: string;
          amount: number;
          kind: CreditEntryKind;
          reason: string;
          actor_email: string | null;
          balance_after: number;
          created_at: string;
        }[];
      };
      admin_list_payments: {
        Args: {
          p_limit?: number;
          p_offset?: number;
          p_status?: PaymentStatus | null;
          p_search?: string | null;
        };
        Returns: {
          id: string;
          user_id: string | null;
          email: string | null;
          amount_cents: number;
          currency: string;
          status: PaymentStatus;
          kind: PaymentKind;
          stripe_invoice_id: string | null;
          stripe_payment_intent_id: string | null;
          description: string | null;
          created_at: string;
          total_count: number;
        }[];
      };
      admin_refund_payment: {
        Args: { p_payment_id: string; p_reason?: string };
        Returns: void;
      };
      admin_revenue_summary: { Args: { p_days_back?: number }; Returns: Json };
      admin_list_expenses: {
        Args: { p_limit?: number; p_days_back?: number };
        Returns: {
          id: string;
          amount_cents: number;
          currency: string;
          category: string;
          vendor: string | null;
          note: string | null;
          incurred_on: string;
          created_by: string | null;
          created_at: string;
        }[];
      };
      admin_upsert_expense: {
        Args: {
          p_id?: string | null;
          p_amount_cents?: number;
          p_currency?: string;
          p_category?: string;
          p_vendor?: string | null;
          p_note?: string | null;
          p_incurred_on?: string;
        };
        Returns: string;
      };
      admin_delete_expense: { Args: { p_id: string }; Returns: void };
      admin_list_coupons: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          code: string;
          type: CouponType;
          value: number;
          max_redemptions: number | null;
          redeemed_count: number;
          expires_at: string | null;
          active: boolean;
          is_referral: boolean;
          description: string | null;
          created_at: string;
        }[];
      };
      admin_upsert_coupon: {
        Args: {
          p_id?: string | null;
          p_code?: string;
          p_type?: CouponType;
          p_value?: number;
          p_max_redemptions?: number | null;
          p_expires_at?: string | null;
          p_active?: boolean;
          p_is_referral?: boolean;
          p_description?: string | null;
        };
        Returns: string;
      };
      admin_delete_coupon: { Args: { p_id: string }; Returns: void };
      admin_list_models: { Args: Record<string, never>; Returns: Json };
      admin_list_providers: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          slug: string;
          name: string;
          base_url: string | null;
          secret_name: string | null;
          enabled: boolean;
          created_at: string;
          updated_at: string;
        }[];
      };
      admin_upsert_model: {
        Args: {
          p_id?: string | null;
          p_provider_id?: string | null;
          p_slug?: string;
          p_display_name?: string;
          p_kind?: string;
          p_enabled?: boolean;
          p_input_price_per_1k?: number;
          p_output_price_per_1k?: number;
        };
        Returns: string;
      };
      admin_set_provider_enabled: {
        Args: { p_provider_id: string; p_enabled: boolean };
        Returns: void;
      };
      admin_list_courses: { Args: Record<string, never>; Returns: Json };
      admin_upsert_course: {
        Args: {
          p_id?: string | null;
          p_subject?: string;
          p_title?: string;
          p_description?: string;
          p_published?: boolean;
          p_sort_order?: number;
        };
        Returns: string;
      };
      admin_delete_course: { Args: { p_id: string }; Returns: void };
      admin_list_lessons: {
        Args: { p_course_id: string };
        Returns: {
          id: string;
          course_id: string;
          title: string;
          body: string;
          document_id: string | null;
          sort_order: number;
          created_at: string;
          updated_at: string;
        }[];
      };
      admin_upsert_lesson: {
        Args: {
          p_id?: string | null;
          p_course_id?: string | null;
          p_title?: string;
          p_body?: string;
          p_document_id?: string | null;
          p_sort_order?: number;
        };
        Returns: string;
      };
      admin_delete_lesson: { Args: { p_id: string }; Returns: void };
      admin_list_quizzes: { Args: { p_course_id: string }; Returns: Json };
      admin_upsert_quiz: {
        Args: {
          p_id?: string | null;
          p_course_id?: string | null;
          p_lesson_id?: string | null;
          p_title?: string;
        };
        Returns: string;
      };
      admin_delete_quiz: { Args: { p_id: string }; Returns: void };
      admin_list_quiz_questions: {
        Args: { p_quiz_id: string };
        Returns: {
          id: string;
          quiz_id: string;
          prompt: string;
          choices: Json;
          correct_index: number;
          sort_order: number;
          created_at: string;
        }[];
      };
      admin_upsert_quiz_question: {
        Args: {
          p_id?: string | null;
          p_quiz_id?: string | null;
          p_prompt?: string;
          p_choices?: Json;
          p_correct_index?: number;
          p_sort_order?: number;
        };
        Returns: string;
      };
      admin_delete_quiz_question: { Args: { p_id: string }; Returns: void };
      admin_list_tickets: {
        Args: {
          p_limit?: number;
          p_offset?: number;
          p_status?: TicketStatus | null;
          p_search?: string | null;
        };
        Returns: {
          id: string;
          user_id: string;
          email: string;
          subject: string;
          status: TicketStatus;
          priority: TicketPriority;
          created_at: string;
          updated_at: string;
          total_count: number;
        }[];
      };
      admin_ticket_messages: {
        Args: { p_ticket_id: string };
        Returns: {
          id: string;
          author_id: string | null;
          email: string | null;
          body: string;
          is_staff: boolean;
          created_at: string;
        }[];
      };
      admin_reply_ticket: {
        Args: { p_ticket_id: string; p_body: string; p_status?: TicketStatus };
        Returns: void;
      };
      admin_set_ticket_status: {
        Args: { p_ticket_id: string; p_status: TicketStatus };
        Returns: void;
      };
      admin_list_feedback: {
        Args: { p_limit?: number };
        Returns: {
          id: string;
          user_id: string | null;
          email: string | null;
          rating: number;
          comment: string | null;
          source: string;
          created_at: string;
        }[];
      };
      admin_list_activity: {
        Args: {
          p_limit?: number;
          p_offset?: number;
          p_kind?: string | null;
          p_search?: string | null;
        };
        Returns: {
          event_type: string;
          label: string;
          detail: string;
          actor_email: string | null;
          occurred_at: string;
          total_count: number;
        }[];
      };
      admin_list_staff: {
        Args: Record<string, never>;
        Returns: {
          user_id: string;
          email: string;
          full_name: string | null;
          role: AppRole;
          permissions: string[];
          unrestricted: boolean;
        }[];
      };
      admin_set_permissions: {
        Args: { p_user_id: string; p_permissions: string[] };
        Returns: void;
      };
      upsert_payment_from_stripe: {
        Args: {
          p_user_id: string | null;
          p_amount_cents: number;
          p_currency: string;
          p_status: PaymentStatus;
          p_kind: PaymentKind;
          p_stripe_invoice_id: string | null;
          p_stripe_payment_intent_id: string | null;
          p_stripe_charge_id: string | null;
          p_description: string | null;
          p_created_at?: string;
        };
        Returns: string;
      };
    };
    Enums: {
      app_role: AppRole;
      app_plan: AppPlan;
      billing_period: BillingPeriod;
      subscription_source: SubscriptionSource;
      announcement_audience: AnnouncementAudience;
      announcement_channel: AnnouncementChannel;
      credit_entry_kind: CreditEntryKind;
      payment_kind: PaymentKind;
      payment_status: PaymentStatus;
      coupon_type: CouponType;
      ticket_status: TicketStatus;
      ticket_priority: TicketPriority;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

// ============================================================
// App-level role type
// ============================================================

export type AppRole = 'admin' | 'teacher' | 'student';
export type AppPlan = 'free' | 'premium' | 'pro';
export type BillingPeriod = 'monthly' | 'yearly';
export type SubscriptionSource = 'stripe' | 'admin';
export type AnnouncementAudience = 'all' | 'free' | 'premium' | 'pro' | 'student' | 'teacher';
export type AnnouncementChannel = 'in_app' | 'email' | 'push';
export type CreditEntryKind = 'grant' | 'deduct' | 'refund' | 'adjust' | 'expire' | 'promo';
export type PaymentKind = 'subscription' | 'one_time' | 'refund' | 'adjustment' | 'credit_pack';
export type PaymentStatus =
  | 'pending'
  | 'succeeded'
  | 'failed'
  | 'refunded'
  | 'partially_refunded'
  | 'canceled';
export type CouponType = 'percent' | 'fixed' | 'credits';
export type TicketStatus = 'open' | 'pending' | 'resolved' | 'closed';
export type TicketPriority = 'low' | 'normal' | 'high';
export type EntitlementFeature =
  | 'general_chat'
  | 'subject_tutors'
  | 'vision'
  | 'image_generation'
  | 'research'
  | 'rag'
  | 'personal_tutor'
  | 'kid_mode'
  | 'mind_maps'
  | 'presentations'
  | 'coding';

// Legacy aliases used elsewhere in the app
export type MessageRole = 'user' | 'assistant';

export type ConversationRow = Database['public']['Tables']['conversations']['Row'];
export type MessageRow = Database['public']['Tables']['messages']['Row'];
export type UsageLogRow = Database['public']['Tables']['usage_log']['Row'];

export type UserRoleRow = Database['public']['Tables']['user_roles']['Row'];

export type MessageAttachmentRow = {
  path: string;
  mimeType: string;
  name: string;
  size?: number;
};
