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
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      alert_decisions: {
        Row: {
          created_at: string
          decision: string
          eligible: boolean
          fingerprint: string
          id: string
          published_at: string | null
          radar_id: string
          reason: string
          run_id: string | null
          title: string | null
          url: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decision: string
          eligible: boolean
          fingerprint: string
          id?: string
          published_at?: string | null
          radar_id: string
          reason: string
          run_id?: string | null
          title?: string | null
          url?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          decision?: string
          eligible?: boolean
          fingerprint?: string
          id?: string
          published_at?: string | null
          radar_id?: string
          reason?: string
          run_id?: string | null
          title?: string | null
          url?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "alert_decisions_radar_id_fkey"
            columns: ["radar_id"]
            isOneToOne: false
            referencedRelation: "radars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alert_decisions_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "monitor_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      alerts: {
        Row: {
          anomaly_score: number | null
          baseline: NonNullable<Json>
          confidence: number
          created_at: string
          event_type: string | null
          feedback: string | null
          id: string
          importance: string
          opened_at: string | null
          opportunity_score: number | null
          potential_impact: string | null
          radar_id: string | null
          sources: NonNullable<Json>
          status: string
          summary: string
          title: string
          user_id: string
          what_changed: string | null
          why_it_matters: string | null
        }
        ComputedFields: never
        Insert: {
          anomaly_score?: number | null
          baseline?: NonNullable<Json>
          confidence?: number
          created_at?: string
          event_type?: string | null
          feedback?: string | null
          id?: string
          importance?: string
          opened_at?: string | null
          opportunity_score?: number | null
          potential_impact?: string | null
          radar_id?: string | null
          sources?: NonNullable<Json>
          status?: string
          summary: string
          title: string
          user_id: string
          what_changed?: string | null
          why_it_matters?: string | null
        }
        Update: {
          anomaly_score?: number | null
          baseline?: NonNullable<Json>
          confidence?: number
          created_at?: string
          event_type?: string | null
          feedback?: string | null
          id?: string
          importance?: string
          opened_at?: string | null
          opportunity_score?: number | null
          potential_impact?: string | null
          radar_id?: string | null
          sources?: NonNullable<Json>
          status?: string
          summary?: string
          title?: string
          user_id?: string
          what_changed?: string | null
          why_it_matters?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "alerts_radar_id_fkey"
            columns: ["radar_id"]
            isOneToOne: false
            referencedRelation: "radars"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_events: {
        Row: {
          created_at: string
          event: string
          id: string
          properties: NonNullable<Json>
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event: string
          id?: string
          properties?: NonNullable<Json>
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event?: string
          id?: string
          properties?: NonNullable<Json>
          user_id?: string | null
        }
        Relationships: []
      }
      asset_analyses: {
        Row: {
          asset_id: string
          created_at: string
          direction: string
          headline_en: string
          headline_sv: string
          id: string
          model: string | null
          sources: NonNullable<Json>
          strength: number
          summary_en: string
          summary_sv: string
          trigger_id: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          created_at?: string
          direction: string
          headline_en: string
          headline_sv: string
          id?: string
          model?: string | null
          sources?: NonNullable<Json>
          strength: number
          summary_en: string
          summary_sv: string
          trigger_id: string
        }
        Update: {
          asset_id?: string
          created_at?: string
          direction?: string
          headline_en?: string
          headline_sv?: string
          id?: string
          model?: string | null
          sources?: NonNullable<Json>
          strength?: number
          summary_en?: string
          summary_sv?: string
          trigger_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "asset_analyses_trigger_id_fkey"
            columns: ["trigger_id"]
            isOneToOne: true
            referencedRelation: "asset_triggers"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_deliveries: {
        Row: {
          alert_id: string | null
          analysis_id: string
          delivered_at: string
          latency_seconds: number
          trigger_detected_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alert_id?: string | null
          analysis_id: string
          delivered_at?: string
          latency_seconds: number
          trigger_detected_at: string
          user_id: string
        }
        Update: {
          alert_id?: string | null
          analysis_id?: string
          delivered_at?: string
          latency_seconds?: number
          trigger_detected_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "asset_deliveries_analysis_id_fkey"
            columns: ["analysis_id"]
            isOneToOne: false
            referencedRelation: "asset_analyses"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_outcomes: {
        Row: {
          asset_id: string
          detected_at: string
          direction: string
          price_1h: number | null
          price_24h: number | null
          price_4h: number | null
          price_at: number
          trigger_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          detected_at: string
          direction: string
          price_1h?: number | null
          price_24h?: number | null
          price_4h?: number | null
          price_at: number
          trigger_id: string
          updated_at?: string
        }
        Update: {
          asset_id?: string
          detected_at?: string
          direction?: string
          price_1h?: number | null
          price_24h?: number | null
          price_4h?: number | null
          price_at?: number
          trigger_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      asset_settings: {
        Row: {
          hidden_assets: string[]
          sensitivity: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          hidden_assets?: string[]
          sensitivity?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          hidden_assets?: string[]
          sensitivity?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      asset_ticks: {
        Row: {
          asset_id: string
          currency: string | null
          fetched_at: string
          id: number
          observed_at: string
          price: number
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          currency?: string | null
          fetched_at?: string
          id?: number
          observed_at: string
          price: number
        }
        Update: {
          asset_id?: string
          currency?: string | null
          fetched_at?: string
          id?: number
          observed_at?: string
          price?: number
        }
        Relationships: []
      }
      asset_triggers: {
        Row: {
          analysis_status: string
          asset_id: string
          change_pct: number
          detected_at: string
          direction: string
          id: string
          price_from: number
          price_to: number
          window_kind: string
        }
        ComputedFields: never
        Insert: {
          analysis_status?: string
          asset_id: string
          change_pct: number
          detected_at?: string
          direction: string
          id?: string
          price_from: number
          price_to: number
          window_kind: string
        }
        Update: {
          analysis_status?: string
          asset_id?: string
          change_pct?: number
          detected_at?: string
          direction?: string
          id?: string
          price_from?: number
          price_to?: number
          window_kind?: string
        }
        Relationships: []
      }
      asset_watches: {
        Row: {
          asset_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          asset_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      cost_budget_blocks: {
        Row: {
          blocked_at: string
          radar_id: string
          reason: string
          run_id: string | null
        }
        ComputedFields: never
        Insert: {
          blocked_at?: string
          radar_id: string
          reason: string
          run_id?: string | null
        }
        Update: {
          blocked_at?: string
          radar_id?: string
          reason?: string
          run_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cost_budget_blocks_radar_id_fkey"
            columns: ["radar_id"]
            isOneToOne: true
            referencedRelation: "radars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cost_budget_blocks_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "monitor_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      cost_budget_settings: {
        Row: {
          key: string
          monthly_budget_usd: number
          stop_latched_at: string | null
          updated_at: string
          warning_percent: number
        }
        ComputedFields: never
        Insert: {
          key: string
          monthly_budget_usd?: number
          stop_latched_at?: string | null
          updated_at?: string
          warning_percent?: number
        }
        Update: {
          key?: string
          monthly_budget_usd?: number
          stop_latched_at?: string | null
          updated_at?: string
          warning_percent?: number
        }
        Relationships: []
      }
      cost_budget_warnings: {
        Row: {
          billing_month: string
          budget_usd: number
          committed_usd: number
          warned_at: string
        }
        ComputedFields: never
        Insert: {
          billing_month: string
          budget_usd: number
          committed_usd: number
          warned_at?: string
        }
        Update: {
          billing_month?: string
          budget_usd?: number
          committed_usd?: number
          warned_at?: string
        }
        Relationships: []
      }
      cost_events: {
        Row: {
          actual_usd: number | null
          attempt_id: string
          billing_month: string
          cached_input_tokens: number | null
          cost_basis: string
          estimated_usd: number | null
          finished_at: string | null
          http_status: number | null
          id: string
          input_tokens: number | null
          model: string | null
          operation: string
          operation_key: string
          output_tokens: number | null
          provider: string
          provider_request_id: string | null
          radar_id: string | null
          rate_version: string | null
          request_count: number
          reserved_usd: number
          run_id: string | null
          search_count: number | null
          started_at: string
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          actual_usd?: number | null
          attempt_id: string
          billing_month?: string
          cached_input_tokens?: number | null
          cost_basis?: string
          estimated_usd?: number | null
          finished_at?: string | null
          http_status?: number | null
          id?: string
          input_tokens?: number | null
          model?: string | null
          operation: string
          operation_key: string
          output_tokens?: number | null
          provider: string
          provider_request_id?: string | null
          radar_id?: string | null
          rate_version?: string | null
          request_count?: number
          reserved_usd?: number
          run_id?: string | null
          search_count?: number | null
          started_at?: string
          status?: string
          user_id?: string | null
        }
        Update: {
          actual_usd?: number | null
          attempt_id?: string
          billing_month?: string
          cached_input_tokens?: number | null
          cost_basis?: string
          estimated_usd?: number | null
          finished_at?: string | null
          http_status?: number | null
          id?: string
          input_tokens?: number | null
          model?: string | null
          operation?: string
          operation_key?: string
          output_tokens?: number | null
          provider?: string
          provider_request_id?: string | null
          radar_id?: string | null
          rate_version?: string | null
          request_count?: number
          reserved_usd?: number
          run_id?: string | null
          search_count?: number | null
          started_at?: string
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cost_events_radar_id_fkey"
            columns: ["radar_id"]
            isOneToOne: false
            referencedRelation: "radars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cost_events_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "monitor_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      cost_provider_rates: {
        Row: {
          model: string
          operation: string
          provider: string
          rate_basis: string
          rate_version: string
          reservation_unit_usd: number | null
          verified: boolean
        }
        ComputedFields: never
        Insert: {
          model?: string
          operation: string
          provider: string
          rate_basis?: string
          rate_version: string
          reservation_unit_usd?: number | null
          verified?: boolean
        }
        Update: {
          model?: string
          operation?: string
          provider?: string
          rate_basis?: string
          rate_version?: string
          reservation_unit_usd?: number | null
          verified?: boolean
        }
        Relationships: []
      }
      custom_assets: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          kind: string
          name: string
          symbol: string
          yahoo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id: string
          kind: string
          name: string
          symbol: string
          yahoo: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          name?: string
          symbol?: string
          yahoo?: string
        }
        Relationships: []
      }
      custom_feeds: {
        Row: {
          created_at: string
          id: string
          label: string
          last_checked_at: string | null
          last_item_at: string | null
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label: string
          last_checked_at?: string | null
          last_item_at?: string | null
          url: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          last_checked_at?: string | null
          last_item_at?: string | null
          url?: string
          user_id?: string
        }
        Relationships: []
      }
      finding_changes: {
        Row: {
          attribute: string
          changed_at: string
          finding_id: string | null
          fingerprint: string
          id: string
          new_raw: string | null
          new_value: string | null
          previous_raw: string | null
          previous_value: string | null
          radar_id: string
          run_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attribute: string
          changed_at?: string
          finding_id?: string | null
          fingerprint: string
          id?: string
          new_raw?: string | null
          new_value?: string | null
          previous_raw?: string | null
          previous_value?: string | null
          radar_id: string
          run_id?: string | null
          user_id: string
        }
        Update: {
          attribute?: string
          changed_at?: string
          finding_id?: string | null
          fingerprint?: string
          id?: string
          new_raw?: string | null
          new_value?: string | null
          previous_raw?: string | null
          previous_value?: string | null
          radar_id?: string
          run_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "finding_changes_finding_id_fkey"
            columns: ["finding_id"]
            isOneToOne: false
            referencedRelation: "findings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finding_changes_radar_id_fkey"
            columns: ["radar_id"]
            isOneToOne: false
            referencedRelation: "radars"
            referencedColumns: ["id"]
          },
        ]
      }
      finding_verifications: {
        Row: {
          attribute: string
          created_at: string
          finding_id: string
          id: string
          note: string | null
          radar_id: string
          updated_at: string
          user_id: string
          verdict: string
          verification_source: string
        }
        ComputedFields: never
        Insert: {
          attribute: string
          created_at?: string
          finding_id: string
          id?: string
          note?: string | null
          radar_id: string
          updated_at?: string
          user_id: string
          verdict: string
          verification_source?: string
        }
        Update: {
          attribute?: string
          created_at?: string
          finding_id?: string
          id?: string
          note?: string | null
          radar_id?: string
          updated_at?: string
          user_id?: string
          verdict?: string
          verification_source?: string
        }
        Relationships: [
          {
            foreignKeyName: "finding_verifications_finding_id_fkey"
            columns: ["finding_id"]
            isOneToOne: false
            referencedRelation: "findings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finding_verifications_radar_id_fkey"
            columns: ["radar_id"]
            isOneToOne: false
            referencedRelation: "radars"
            referencedColumns: ["id"]
          },
        ]
      }
      findings: {
        Row: {
          anomaly_score: number | null
          attributes: NonNullable<Json>
          availability: string | null
          baseline: NonNullable<Json>
          baseline_computed_at: string | null
          baseline_confidence: number | null
          baseline_status: string
          currency: string | null
          detail_fetched_at: string | null
          detail_status: string
          discovery_url: string | null
          entity: string | null
          event_date: string | null
          fingerprint: string
          first_seen_at: string
          id: string
          last_changed_at: string | null
          last_run_id: string | null
          last_seen_at: string
          numeric_value: number | null
          opportunity_score: number | null
          origin: string
          primary_url: string | null
          published_at: string | null
          radar_id: string
          retrieved_at: string | null
          secondary_sources: NonNullable<Json>
          snapshot: NonNullable<Json>
          source_updated_at: string | null
          title: string
          url: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          anomaly_score?: number | null
          attributes?: NonNullable<Json>
          availability?: string | null
          baseline?: NonNullable<Json>
          baseline_computed_at?: string | null
          baseline_confidence?: number | null
          baseline_status?: string
          currency?: string | null
          detail_fetched_at?: string | null
          detail_status?: string
          discovery_url?: string | null
          entity?: string | null
          event_date?: string | null
          fingerprint: string
          first_seen_at?: string
          id?: string
          last_changed_at?: string | null
          last_run_id?: string | null
          last_seen_at?: string
          numeric_value?: number | null
          opportunity_score?: number | null
          origin?: string
          primary_url?: string | null
          published_at?: string | null
          radar_id: string
          retrieved_at?: string | null
          secondary_sources?: NonNullable<Json>
          snapshot?: NonNullable<Json>
          source_updated_at?: string | null
          title: string
          url?: string | null
          user_id: string
        }
        Update: {
          anomaly_score?: number | null
          attributes?: NonNullable<Json>
          availability?: string | null
          baseline?: NonNullable<Json>
          baseline_computed_at?: string | null
          baseline_confidence?: number | null
          baseline_status?: string
          currency?: string | null
          detail_fetched_at?: string | null
          detail_status?: string
          discovery_url?: string | null
          entity?: string | null
          event_date?: string | null
          fingerprint?: string
          first_seen_at?: string
          id?: string
          last_changed_at?: string | null
          last_run_id?: string | null
          last_seen_at?: string
          numeric_value?: number | null
          opportunity_score?: number | null
          origin?: string
          primary_url?: string | null
          published_at?: string | null
          radar_id?: string
          retrieved_at?: string | null
          secondary_sources?: NonNullable<Json>
          snapshot?: NonNullable<Json>
          source_updated_at?: string | null
          title?: string
          url?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "findings_radar_id_fkey"
            columns: ["radar_id"]
            isOneToOne: false
            referencedRelation: "radars"
            referencedColumns: ["id"]
          },
        ]
      }
      market_events: {
        Row: {
          affected_assets: NonNullable<Json>
          ai_analysis: string
          alert_count: number
          alerted: boolean
          categories: string[]
          confidence: number
          correlation: NonNullable<Json>
          created_at: string
          detected_at: string
          entities: string[]
          event_key: string
          event_type: string
          fact_confidence: number
          fact_summary: string
          id: string
          importance_score: number
          independent_sources: number
          instrument: string | null
          interpretation_confidence: number
          last_alerted_at: string | null
          last_updated_at: string
          market_change_pct: number | null
          market_reactions: NonNullable<Json>
          market_value: number | null
          metric: string | null
          novelty_score: number
          published_at: string | null
          radar_id: string
          relevance: number
          run_id: string | null
          severity: string
          source_count: number
          source_identities: NonNullable<Json>
          source_quality: string
          sources: NonNullable<Json>
          status: string
          timeline: NonNullable<Json>
          title: string
          updated_at: string
          user_id: string
          what_to_watch: string | null
        }
        ComputedFields: never
        Insert: {
          affected_assets?: NonNullable<Json>
          ai_analysis?: string
          alert_count?: number
          alerted?: boolean
          categories?: string[]
          confidence?: number
          correlation?: NonNullable<Json>
          created_at?: string
          detected_at?: string
          entities?: string[]
          event_key: string
          event_type?: string
          fact_confidence?: number
          fact_summary?: string
          id?: string
          importance_score?: number
          independent_sources?: number
          instrument?: string | null
          interpretation_confidence?: number
          last_alerted_at?: string | null
          last_updated_at?: string
          market_change_pct?: number | null
          market_reactions?: NonNullable<Json>
          market_value?: number | null
          metric?: string | null
          novelty_score?: number
          published_at?: string | null
          radar_id: string
          relevance?: number
          run_id?: string | null
          severity?: string
          source_count?: number
          source_identities?: NonNullable<Json>
          source_quality?: string
          sources?: NonNullable<Json>
          status?: string
          timeline?: NonNullable<Json>
          title: string
          updated_at?: string
          user_id: string
          what_to_watch?: string | null
        }
        Update: {
          affected_assets?: NonNullable<Json>
          ai_analysis?: string
          alert_count?: number
          alerted?: boolean
          categories?: string[]
          confidence?: number
          correlation?: NonNullable<Json>
          created_at?: string
          detected_at?: string
          entities?: string[]
          event_key?: string
          event_type?: string
          fact_confidence?: number
          fact_summary?: string
          id?: string
          importance_score?: number
          independent_sources?: number
          instrument?: string | null
          interpretation_confidence?: number
          last_alerted_at?: string | null
          last_updated_at?: string
          market_change_pct?: number | null
          market_reactions?: NonNullable<Json>
          market_value?: number | null
          metric?: string | null
          novelty_score?: number
          published_at?: string | null
          radar_id?: string
          relevance?: number
          run_id?: string | null
          severity?: string
          source_count?: number
          source_identities?: NonNullable<Json>
          source_quality?: string
          sources?: NonNullable<Json>
          status?: string
          timeline?: NonNullable<Json>
          title?: string
          updated_at?: string
          user_id?: string
          what_to_watch?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "market_events_radar_id_fkey"
            columns: ["radar_id"]
            isOneToOne: false
            referencedRelation: "radars"
            referencedColumns: ["id"]
          },
        ]
      }
      market_observations: {
        Row: {
          base_currency: string | null
          confidence: number
          created_at: string
          currency: string | null
          id: string
          instrument: string
          instrument_kind: string
          metadata: NonNullable<Json>
          metric: string
          observed_at: string
          quote_currency: string | null
          radar_id: string
          retrieved_at: string
          run_id: string | null
          sources: NonNullable<Json>
          status: string
          unit: string | null
          user_id: string
          value: number
        }
        ComputedFields: never
        Insert: {
          base_currency?: string | null
          confidence?: number
          created_at?: string
          currency?: string | null
          id?: string
          instrument: string
          instrument_kind?: string
          metadata?: NonNullable<Json>
          metric: string
          observed_at: string
          quote_currency?: string | null
          radar_id: string
          retrieved_at?: string
          run_id?: string | null
          sources?: NonNullable<Json>
          status?: string
          unit?: string | null
          user_id: string
          value: number
        }
        Update: {
          base_currency?: string | null
          confidence?: number
          created_at?: string
          currency?: string | null
          id?: string
          instrument?: string
          instrument_kind?: string
          metadata?: NonNullable<Json>
          metric?: string
          observed_at?: string
          quote_currency?: string | null
          radar_id?: string
          retrieved_at?: string
          run_id?: string | null
          sources?: NonNullable<Json>
          status?: string
          unit?: string | null
          user_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "market_observations_radar_id_fkey"
            columns: ["radar_id"]
            isOneToOne: false
            referencedRelation: "radars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_observations_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "monitor_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      markets: {
        Row: {
          active: boolean
          code: string
          country_codes: string[]
          created_at: string
          currency: string
          locale: string
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          country_codes?: string[]
          created_at?: string
          currency: string
          locale?: string
          name: string
          sort_order?: number
        }
        Update: {
          active?: boolean
          code?: string
          country_codes?: string[]
          created_at?: string
          currency?: string
          locale?: string
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      monitor_runs: {
        Row: {
          alerts_created: number
          ambiguous_price_joins: number
          attempt: number
          attributes_extracted: number
          attributes_missing: number
          attributes_verified: number
          baseline_findings: number
          baselines_backfilled: number
          baselines_computed: number
          baselines_insufficient: number
          blocked_pages: number
          candidates_discovered: number
          candidates_selected: number
          comparable_coverage: number
          comparable_observations: number
          continuation_count: number
          cost_ceiling: number
          cost_estimate: number
          criteria_matched: number
          criteria_rejected: number
          criteria_unverified: number
          current_phase: string
          detail_candidates_blocked: number
          detail_candidates_cached: number
          detail_candidates_completed: number
          detail_candidates_failed: number
          detail_candidates_remaining: number
          detail_candidates_started: number
          detail_candidates_timeout: number
          detail_cost_estimate: number
          detail_fetch_budget: number
          detail_fetches_attempted: number
          detail_fetches_failed: number
          detail_fetches_ok: number
          detail_fetches_skipped_backoff: number
          detail_queue_created: number
          direct_links_unverified: number
          direct_links_verified: number
          discovered_listings: number
          duplicates_removed: number
          error: string | null
          evidence_conflicts: number
          evidence_merge_count: number
          extraction_ai_calls: number
          extraction_attempted: number
          extraction_sources_used: string[]
          extractions_failed: number
          extractions_ok: number
          failed_at: string | null
          failure_reason: string | null
          finished_at: string | null
          first_useful_result_at: string | null
          heartbeat_at: string | null
          id: string
          identifiers_found: number
          images_found: number
          images_persisted: number
          incremental_findings: number
          index_cards_used: number
          index_pages_expanded: number
          index_pages_fetched: number
          index_prices_joined: number
          indexes_exhausted: number
          items_found: number
          items_merged: number
          jsonld_found: number
          last_successful_operation: string | null
          listings_removed: number
          matching_listings: number
          monitoring_transition: boolean
          new_items: number
          og_data_found: number
          pagination_pages_attempted: number
          pagination_pages_blocked: number
          pagination_pages_skipped: number
          pagination_pages_succeeded: number
          persisted_findings: number
          phase_started_at: string | null
          provider: string | null
          radar_id: string
          reverified_findings: number
          run_type: string
          scan_phase: string
          search_failures: number
          search_requests: number
          search_successes: number
          sources_retrieved: number
          started_at: string
          status: string
          structured_prices_joined: number
          suppressed_baseline: number
          suppressed_duplicate: number
          suppressed_recency: number
          suppressed_relevance: number
          termination_reason: string | null
          unknown_prices: number
          usable_comparables: number
          user_id: string
          visual_observations: number
          worker_finished_at: string | null
          worker_started_at: string | null
        }
        ComputedFields: never
        Insert: {
          alerts_created?: number
          ambiguous_price_joins?: number
          attempt?: number
          attributes_extracted?: number
          attributes_missing?: number
          attributes_verified?: number
          baseline_findings?: number
          baselines_backfilled?: number
          baselines_computed?: number
          baselines_insufficient?: number
          blocked_pages?: number
          candidates_discovered?: number
          candidates_selected?: number
          comparable_coverage?: number
          comparable_observations?: number
          continuation_count?: number
          cost_ceiling?: number
          cost_estimate?: number
          criteria_matched?: number
          criteria_rejected?: number
          criteria_unverified?: number
          current_phase?: string
          detail_candidates_blocked?: number
          detail_candidates_cached?: number
          detail_candidates_completed?: number
          detail_candidates_failed?: number
          detail_candidates_remaining?: number
          detail_candidates_started?: number
          detail_candidates_timeout?: number
          detail_cost_estimate?: number
          detail_fetch_budget?: number
          detail_fetches_attempted?: number
          detail_fetches_failed?: number
          detail_fetches_ok?: number
          detail_fetches_skipped_backoff?: number
          detail_queue_created?: number
          direct_links_unverified?: number
          direct_links_verified?: number
          discovered_listings?: number
          duplicates_removed?: number
          error?: string | null
          evidence_conflicts?: number
          evidence_merge_count?: number
          extraction_ai_calls?: number
          extraction_attempted?: number
          extraction_sources_used?: string[]
          extractions_failed?: number
          extractions_ok?: number
          failed_at?: string | null
          failure_reason?: string | null
          finished_at?: string | null
          first_useful_result_at?: string | null
          heartbeat_at?: string | null
          id?: string
          identifiers_found?: number
          images_found?: number
          images_persisted?: number
          incremental_findings?: number
          index_cards_used?: number
          index_pages_expanded?: number
          index_pages_fetched?: number
          index_prices_joined?: number
          indexes_exhausted?: number
          items_found?: number
          items_merged?: number
          jsonld_found?: number
          last_successful_operation?: string | null
          listings_removed?: number
          matching_listings?: number
          monitoring_transition?: boolean
          new_items?: number
          og_data_found?: number
          pagination_pages_attempted?: number
          pagination_pages_blocked?: number
          pagination_pages_skipped?: number
          pagination_pages_succeeded?: number
          persisted_findings?: number
          phase_started_at?: string | null
          provider?: string | null
          radar_id: string
          reverified_findings?: number
          run_type?: string
          scan_phase?: string
          search_failures?: number
          search_requests?: number
          search_successes?: number
          sources_retrieved?: number
          started_at?: string
          status?: string
          structured_prices_joined?: number
          suppressed_baseline?: number
          suppressed_duplicate?: number
          suppressed_recency?: number
          suppressed_relevance?: number
          termination_reason?: string | null
          unknown_prices?: number
          usable_comparables?: number
          user_id: string
          visual_observations?: number
          worker_finished_at?: string | null
          worker_started_at?: string | null
        }
        Update: {
          alerts_created?: number
          ambiguous_price_joins?: number
          attempt?: number
          attributes_extracted?: number
          attributes_missing?: number
          attributes_verified?: number
          baseline_findings?: number
          baselines_backfilled?: number
          baselines_computed?: number
          baselines_insufficient?: number
          blocked_pages?: number
          candidates_discovered?: number
          candidates_selected?: number
          comparable_coverage?: number
          comparable_observations?: number
          continuation_count?: number
          cost_ceiling?: number
          cost_estimate?: number
          criteria_matched?: number
          criteria_rejected?: number
          criteria_unverified?: number
          current_phase?: string
          detail_candidates_blocked?: number
          detail_candidates_cached?: number
          detail_candidates_completed?: number
          detail_candidates_failed?: number
          detail_candidates_remaining?: number
          detail_candidates_started?: number
          detail_candidates_timeout?: number
          detail_cost_estimate?: number
          detail_fetch_budget?: number
          detail_fetches_attempted?: number
          detail_fetches_failed?: number
          detail_fetches_ok?: number
          detail_fetches_skipped_backoff?: number
          detail_queue_created?: number
          direct_links_unverified?: number
          direct_links_verified?: number
          discovered_listings?: number
          duplicates_removed?: number
          error?: string | null
          evidence_conflicts?: number
          evidence_merge_count?: number
          extraction_ai_calls?: number
          extraction_attempted?: number
          extraction_sources_used?: string[]
          extractions_failed?: number
          extractions_ok?: number
          failed_at?: string | null
          failure_reason?: string | null
          finished_at?: string | null
          first_useful_result_at?: string | null
          heartbeat_at?: string | null
          id?: string
          identifiers_found?: number
          images_found?: number
          images_persisted?: number
          incremental_findings?: number
          index_cards_used?: number
          index_pages_expanded?: number
          index_pages_fetched?: number
          index_prices_joined?: number
          indexes_exhausted?: number
          items_found?: number
          items_merged?: number
          jsonld_found?: number
          last_successful_operation?: string | null
          listings_removed?: number
          matching_listings?: number
          monitoring_transition?: boolean
          new_items?: number
          og_data_found?: number
          pagination_pages_attempted?: number
          pagination_pages_blocked?: number
          pagination_pages_skipped?: number
          pagination_pages_succeeded?: number
          persisted_findings?: number
          phase_started_at?: string | null
          provider?: string | null
          radar_id?: string
          reverified_findings?: number
          run_type?: string
          scan_phase?: string
          search_failures?: number
          search_requests?: number
          search_successes?: number
          sources_retrieved?: number
          started_at?: string
          status?: string
          structured_prices_joined?: number
          suppressed_baseline?: number
          suppressed_duplicate?: number
          suppressed_recency?: number
          suppressed_relevance?: number
          termination_reason?: string | null
          unknown_prices?: number
          usable_comparables?: number
          user_id?: string
          visual_observations?: number
          worker_finished_at?: string | null
          worker_started_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "monitor_runs_radar_id_fkey"
            columns: ["radar_id"]
            isOneToOne: false
            referencedRelation: "radars"
            referencedColumns: ["id"]
          },
        ]
      }
      monitoring_health: {
        Row: {
          endpoint: string
          last_error: string | null
          last_error_at: string | null
          last_success_at: string | null
        }
        ComputedFields: never
        Insert: {
          endpoint: string
          last_error?: string | null
          last_error_at?: string | null
          last_success_at?: string | null
        }
        Update: {
          endpoint?: string
          last_error?: string | null
          last_error_at?: string | null
          last_success_at?: string | null
        }
        Relationships: []
      }
      monitoring_operators: {
        Row: {
          user_id: string
        }
        ComputedFields: never
        Insert: {
          user_id: string
        }
        Update: {
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "monitoring_operators_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      monitoring_warnings: {
        Row: {
          detected_at: string
          last_success_at: string | null
          radar_id: string
          reason: string
          resolved_at: string | null
        }
        ComputedFields: never
        Insert: {
          detected_at?: string
          last_success_at?: string | null
          radar_id: string
          reason: string
          resolved_at?: string | null
        }
        Update: {
          detected_at?: string
          last_success_at?: string | null
          radar_id?: string
          reason?: string
          resolved_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "monitoring_warnings_radar_id_fkey"
            columns: ["radar_id"]
            isOneToOne: true
            referencedRelation: "radars"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_prices: {
        Row: {
          active: boolean
          amount_minor: number
          billing_interval: string
          created_at: string
          currency: string
          id: string
          market_code: string
          plan_key: string
          stripe_price_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount_minor: number
          billing_interval: string
          created_at?: string
          currency: string
          id?: string
          market_code: string
          plan_key: string
          stripe_price_id: string
        }
        Update: {
          active?: boolean
          amount_minor?: number
          billing_interval?: string
          created_at?: string
          currency?: string
          id?: string
          market_code?: string
          plan_key?: string
          stripe_price_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_prices_market_code_fkey"
            columns: ["market_code"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "plan_prices_plan_key_fkey"
            columns: ["plan_key"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["key"]
          },
        ]
      }
      plans: {
        Row: {
          active: boolean
          created_at: string
          currency: string
          detail_fetch_level: string
          features: NonNullable<Json>
          history_days: number
          interval: string
          key: string
          max_alerts_per_month: number | null
          max_detail_fetches: number
          max_radars: number
          min_check_interval_minutes: number
          name: string
          price_amount: number
          price_amount_yearly: number
          priority_processing: boolean
          sort_order: number
          stripe_price_id: string | null
          stripe_price_id_yearly: string | null
          stripe_product_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          currency?: string
          detail_fetch_level?: string
          features?: NonNullable<Json>
          history_days?: number
          interval?: string
          key: string
          max_alerts_per_month?: number | null
          max_detail_fetches?: number
          max_radars?: number
          min_check_interval_minutes?: number
          name: string
          price_amount?: number
          price_amount_yearly?: number
          priority_processing?: boolean
          sort_order?: number
          stripe_price_id?: string | null
          stripe_price_id_yearly?: string | null
          stripe_product_id?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          currency?: string
          detail_fetch_level?: string
          features?: NonNullable<Json>
          history_days?: number
          interval?: string
          key?: string
          max_alerts_per_month?: number | null
          max_detail_fetches?: number
          max_radars?: number
          min_check_interval_minutes?: number
          name?: string
          price_amount?: number
          price_amount_yearly?: number
          priority_processing?: boolean
          sort_order?: number
          stripe_price_id?: string | null
          stripe_price_id_yearly?: string | null
          stripe_product_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          digest_hour: number
          display_name: string | null
          email: string | null
          id: string
          is_internal: boolean
          market_code: string | null
          notification_email: boolean
          onboarding_done: boolean
          plan_key: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          digest_hour?: number
          display_name?: string | null
          email?: string | null
          id: string
          is_internal?: boolean
          market_code?: string | null
          notification_email?: boolean
          onboarding_done?: boolean
          plan_key?: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          digest_hour?: number
          display_name?: string | null
          email?: string | null
          id?: string
          is_internal?: boolean
          market_code?: string | null
          notification_email?: boolean
          onboarding_done?: boolean
          plan_key?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_market_code_fkey"
            columns: ["market_code"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["code"]
          },
        ]
      }
      push_devices: {
        Row: {
          created_at: string
          enabled: boolean
          environment: string
          id: string
          invalidated_at: string | null
          last_seen_at: string
          platform: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          environment: string
          id?: string
          invalidated_at?: string | null
          last_seen_at?: string
          platform?: string
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          environment?: string
          id?: string
          invalidated_at?: string | null
          last_seen_at?: string
          platform?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      push_outbox: {
        Row: {
          alert_id: string
          attempts: number
          created_at: string
          id: string
          last_error: string | null
          sent_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alert_id: string
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          sent_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          alert_id?: string
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          sent_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_outbox_alert_id_fkey"
            columns: ["alert_id"]
            isOneToOne: true
            referencedRelation: "alerts"
            referencedColumns: ["id"]
          },
        ]
      }
      radars: {
        Row: {
          active_run_id: string | null
          allow_broad_comparison: boolean
          baseline_completed: boolean
          baseline_completed_at: string | null
          category: string
          config: NonNullable<Json>
          created_at: string
          criteria_updated_at: string | null
          frequency: string
          id: string
          initial_listings_count: number
          initial_scan_completed_at: string | null
          initial_scan_started_at: string | null
          is_test: boolean
          last_run_at: string | null
          last_successful_sweep_at: string | null
          max_detail_fetches: number
          max_sweep_cost: number
          memory: NonNullable<Json>
          min_comparables: number
          mode: string
          monitoring_window: string
          name: string
          next_run_at: string | null
          notify_impact_levels: string[] | null
          raw_request: string
          recency_days: number
          recency_source: string
          scan_state: string
          scheduled_start_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_run_id?: string | null
          allow_broad_comparison?: boolean
          baseline_completed?: boolean
          baseline_completed_at?: string | null
          category?: string
          config?: NonNullable<Json>
          created_at?: string
          criteria_updated_at?: string | null
          frequency?: string
          id?: string
          initial_listings_count?: number
          initial_scan_completed_at?: string | null
          initial_scan_started_at?: string | null
          is_test?: boolean
          last_run_at?: string | null
          last_successful_sweep_at?: string | null
          max_detail_fetches?: number
          max_sweep_cost?: number
          memory?: NonNullable<Json>
          min_comparables?: number
          mode?: string
          monitoring_window?: string
          name: string
          next_run_at?: string | null
          notify_impact_levels?: string[] | null
          raw_request: string
          recency_days?: number
          recency_source?: string
          scan_state?: string
          scheduled_start_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active_run_id?: string | null
          allow_broad_comparison?: boolean
          baseline_completed?: boolean
          baseline_completed_at?: string | null
          category?: string
          config?: NonNullable<Json>
          created_at?: string
          criteria_updated_at?: string | null
          frequency?: string
          id?: string
          initial_listings_count?: number
          initial_scan_completed_at?: string | null
          initial_scan_started_at?: string | null
          is_test?: boolean
          last_run_at?: string | null
          last_successful_sweep_at?: string | null
          max_detail_fetches?: number
          max_sweep_cost?: number
          memory?: NonNullable<Json>
          min_comparables?: number
          mode?: string
          monitoring_window?: string
          name?: string
          next_run_at?: string | null
          notify_impact_levels?: string[] | null
          raw_request?: string
          recency_days?: number
          recency_source?: string
          scan_state?: string
          scheduled_start_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reports: {
        Row: {
          content: NonNullable<Json>
          created_at: string
          id: string
          kind: string
          period_end: string
          period_start: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: NonNullable<Json>
          created_at?: string
          id?: string
          kind?: string
          period_end: string
          period_start: string
          user_id: string
        }
        Update: {
          content?: NonNullable<Json>
          created_at?: string
          id?: string
          kind?: string
          period_end?: string
          period_start?: string
          user_id?: string
        }
        Relationships: []
      }
      research_sources: {
        Row: {
          created_at: string
          first_seen_at: string
          id: string
          last_seen_at: string
          provider: string
          published_at: string | null
          publisher: string | null
          query: string | null
          radar_id: string
          retrieved_at: string
          run_id: string | null
          snippet: string
          source_updated_at: string | null
          title: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          provider?: string
          published_at?: string | null
          publisher?: string | null
          query?: string | null
          radar_id: string
          retrieved_at?: string
          run_id?: string | null
          snippet?: string
          source_updated_at?: string | null
          title: string
          url: string
          user_id: string
        }
        Update: {
          created_at?: string
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          provider?: string
          published_at?: string | null
          publisher?: string | null
          query?: string | null
          radar_id?: string
          retrieved_at?: string
          run_id?: string | null
          snippet?: string
          source_updated_at?: string | null
          title?: string
          url?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "research_sources_radar_id_fkey"
            columns: ["radar_id"]
            isOneToOne: false
            referencedRelation: "radars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "research_sources_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "monitor_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      run_checkpoints: {
        Row: {
          created_at: string
          id: string
          key: string
          phase: string | null
          radar_id: string | null
          run_id: string
          schema_version: number
          updated_at: string
          user_id: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key: string
          phase?: string | null
          radar_id?: string | null
          run_id: string
          schema_version?: number
          updated_at?: string
          user_id: string
          value: NonNullable<Json>
        }
        Update: {
          created_at?: string
          id?: string
          key?: string
          phase?: string | null
          radar_id?: string | null
          run_id?: string
          schema_version?: number
          updated_at?: string
          user_id?: string
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "run_checkpoints_radar_id_fkey"
            columns: ["radar_id"]
            isOneToOne: false
            referencedRelation: "radars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "run_checkpoints_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "monitor_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      source_fetch_stats: {
        Row: {
          attempts: number
          failures: number
          host: string
          id: string
          last_attempt_at: string | null
          last_failure_reason: string | null
          last_success_at: string | null
          successes: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          failures?: number
          host: string
          id?: string
          last_attempt_at?: string | null
          last_failure_reason?: string | null
          last_success_at?: string | null
          successes?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          failures?: number
          host?: string
          id?: string
          last_attempt_at?: string | null
          last_failure_reason?: string | null
          last_success_at?: string | null
          successes?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          billing_interval: string
          cancel_at: string | null
          cancel_at_period_end: boolean
          created_at: string
          currency: string | null
          current_period_end: string | null
          environment: string
          id: string
          market_code: string | null
          pending_effective_at: string | null
          pending_plan_key: string | null
          plan_key: string
          price_id: string | null
          provider: string
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          billing_interval?: string
          cancel_at?: string | null
          cancel_at_period_end?: boolean
          created_at?: string
          currency?: string | null
          current_period_end?: string | null
          environment?: string
          id?: string
          market_code?: string | null
          pending_effective_at?: string | null
          pending_plan_key?: string | null
          plan_key: string
          price_id?: string | null
          provider?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          billing_interval?: string
          cancel_at?: string | null
          cancel_at_period_end?: boolean
          created_at?: string
          currency?: string | null
          current_period_end?: string | null
          environment?: string
          id?: string
          market_code?: string | null
          pending_effective_at?: string | null
          pending_plan_key?: string | null
          plan_key?: string
          price_id?: string | null
          provider?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_plan_key_fkey"
            columns: ["plan_key"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["key"]
          },
        ]
      }
      url_fetch_state: {
        Row: {
          consecutive_failures: number
          host: string
          id: string
          last_attempt_at: string | null
          last_reason: string | null
          last_success_at: string | null
          next_attempt_at: string | null
          updated_at: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consecutive_failures?: number
          host: string
          id?: string
          last_attempt_at?: string | null
          last_reason?: string | null
          last_success_at?: string | null
          next_attempt_at?: string | null
          updated_at?: string
          url: string
          user_id: string
        }
        Update: {
          consecutive_failures?: number
          host?: string
          id?: string
          last_attempt_at?: string | null
          last_reason?: string | null
          last_success_at?: string | null
          next_attempt_at?: string | null
          updated_at?: string
          url?: string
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
          role: Database["public"]["Enums"]["app_role"]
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
      alerts_this_month: { Args: Record<PropertyKey, never>; Returns: number }
      check_cost_budget: { Args: { p_radar_id?: string }; Returns: Json }
      cost_event_admission: {
        Args: { p_event: Json; p_units?: number }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      register_push_device: {
        Args: { p_environment: string; p_token: string }
        Returns: undefined
      }
      reserve_cost_event: {
        Args: { p_event: Json; p_units?: number }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "user"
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
      app_role: ["admin", "user"],
    },
  },
} as const
