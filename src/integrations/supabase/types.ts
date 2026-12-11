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
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      empresa_config: {
        Row: {
          ciudad: string | null
          color_principal: string | null
          correo_contacto: string | null
          domicilio: string | null
          dominio_app: string | null
          giro: string | null
          giro_otro: string | null
          id: number
          logo_claro_path: string | null
          logo_oscuro_path: string | null
          nombre_comercial: string
          primeros_pasos_completos: boolean
          razon_social: string | null
          remitente_email: string | null
          remitente_nombre: string | null
          rfc: string | null
          sitio_web: string | null
          telefono: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          ciudad?: string | null
          color_principal?: string | null
          correo_contacto?: string | null
          domicilio?: string | null
          dominio_app?: string | null
          giro?: string | null
          giro_otro?: string | null
          id?: number
          logo_claro_path?: string | null
          logo_oscuro_path?: string | null
          nombre_comercial?: string
          primeros_pasos_completos?: boolean
          razon_social?: string | null
          remitente_email?: string | null
          remitente_nombre?: string | null
          rfc?: string | null
          sitio_web?: string | null
          telefono?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ciudad?: string | null
          color_principal?: string | null
          correo_contacto?: string | null
          domicilio?: string | null
          dominio_app?: string | null
          giro?: string | null
          giro_otro?: string | null
          id?: number
          logo_claro_path?: string | null
          logo_oscuro_path?: string | null
          nombre_comercial?: string
          primeros_pasos_completos?: boolean
          razon_social?: string | null
          remitente_email?: string | null
          remitente_nombre?: string | null
          rfc?: string | null
          sitio_web?: string | null
          telefono?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      advances: {
        Row: {
          aplicado_en_quincena: boolean | null
          created_at: string | null
          created_by: string | null
          employee_id: string
          fecha: string
          id: string
          metodo_entrega: string | null
          monto: number
          motivo: string | null
          payroll_id: string | null
        }
        ComputedFields: never
        Insert: {
          aplicado_en_quincena?: boolean | null
          created_at?: string | null
          created_by?: string | null
          employee_id: string
          fecha?: string
          id?: string
          metodo_entrega?: string | null
          monto: number
          motivo?: string | null
          payroll_id?: string | null
        }
        Update: {
          aplicado_en_quincena?: boolean | null
          created_at?: string | null
          created_by?: string | null
          employee_id?: string
          fecha?: string
          id?: string
          metodo_entrega?: string | null
          monto?: number
          motivo?: string | null
          payroll_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "advances_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "advances_payroll_id_fkey"
            columns: ["payroll_id"]
            isOneToOne: false
            referencedRelation: "payroll"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_records: {
        Row: {
          created_at: string | null
          distance_meters: number | null
          employee_id: string
          id: string
          is_early_departure: boolean | null
          is_late: boolean | null
          latitude: number | null
          longitude: number | null
          recorded_at: string
          sucursal_id: string
          type: string
          verified: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          distance_meters?: number | null
          employee_id: string
          id?: string
          is_early_departure?: boolean | null
          is_late?: boolean | null
          latitude?: number | null
          longitude?: number | null
          recorded_at?: string
          sucursal_id: string
          type: string
          verified?: boolean
        }
        Update: {
          created_at?: string | null
          distance_meters?: number | null
          employee_id?: string
          id?: string
          is_early_departure?: boolean | null
          is_late?: boolean | null
          latitude?: number | null
          longitude?: number | null
          recorded_at?: string
          sucursal_id?: string
          type?: string
          verified?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "attendance_records_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_sucursal_id_fkey"
            columns: ["sucursal_id"]
            isOneToOne: false
            referencedRelation: "sucursales"
            referencedColumns: ["id"]
          },
        ]
      }
      bonuses: {
        Row: {
          advance_id: string | null
          aplicado: boolean | null
          concepto: string
          created_at: string | null
          created_by: string | null
          employee_id: string
          fecha: string | null
          id: string
          monto: number
          payroll_id: string | null
        }
        ComputedFields: never
        Insert: {
          advance_id?: string | null
          aplicado?: boolean | null
          concepto: string
          created_at?: string | null
          created_by?: string | null
          employee_id: string
          fecha?: string | null
          id?: string
          monto: number
          payroll_id?: string | null
        }
        Update: {
          advance_id?: string | null
          aplicado?: boolean | null
          concepto?: string
          created_at?: string | null
          created_by?: string | null
          employee_id?: string
          fecha?: string | null
          id?: string
          monto?: number
          payroll_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bonuses_advance_id_fkey"
            columns: ["advance_id"]
            isOneToOne: false
            referencedRelation: "advances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonuses_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonuses_payroll_id_fkey"
            columns: ["payroll_id"]
            isOneToOne: false
            referencedRelation: "payroll"
            referencedColumns: ["id"]
          },
        ]
      }
      branch_expenses: {
        Row: {
          comprobante_path: string
          created_at: string
          created_by: string | null
          detalle: string | null
          employee_id: string | null
          fecha: string
          id: string
          metodo_pago: string
          monto: number
          proveedor: string
          registrado_por_nombre: string | null
          sucursal: string
          ticket_caja_path: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          comprobante_path: string
          created_at?: string
          created_by?: string | null
          detalle?: string | null
          employee_id?: string | null
          fecha: string
          id?: string
          metodo_pago: string
          monto: number
          proveedor: string
          registrado_por_nombre?: string | null
          sucursal: string
          ticket_caja_path?: string | null
          updated_at?: string
        }
        Update: {
          comprobante_path?: string
          created_at?: string
          created_by?: string | null
          detalle?: string | null
          employee_id?: string | null
          fecha?: string
          id?: string
          metodo_pago?: string
          monto?: number
          proveedor?: string
          registrado_por_nombre?: string | null
          sucursal?: string
          ticket_caja_path?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "branch_expenses_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_event_completions: {
        Row: {
          completado_en: string
          completado_por: string
          estado: string
          event_id: string
          fecha_evento: string
          id: string
        }
        ComputedFields: never
        Insert: {
          completado_en?: string
          completado_por?: string
          estado?: string
          event_id: string
          fecha_evento: string
          id?: string
        }
        Update: {
          completado_en?: string
          completado_por?: string
          estado?: string
          event_id?: string
          fecha_evento?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_event_completions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "calendar_events"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_events: {
        Row: {
          alerta_lideres: boolean
          created_at: string
          created_by: string | null
          descripcion: string | null
          fecha: string
          fecha_fin_recurrencia: string | null
          hora: string | null
          id: string
          provider_id: string | null
          recurrence_interval: number
          recurrencia: string
          sucursal: string | null
          sucursales: string[] | null
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alerta_lideres?: boolean
          created_at?: string
          created_by?: string | null
          descripcion?: string | null
          fecha: string
          fecha_fin_recurrencia?: string | null
          hora?: string | null
          id?: string
          provider_id?: string | null
          recurrence_interval?: number
          recurrencia?: string
          sucursal?: string | null
          sucursales?: string[] | null
          titulo: string
          updated_at?: string
        }
        Update: {
          alerta_lideres?: boolean
          created_at?: string
          created_by?: string | null
          descripcion?: string | null
          fecha?: string
          fecha_fin_recurrencia?: string | null
          hora?: string | null
          id?: string
          provider_id?: string | null
          recurrence_interval?: number
          recurrencia?: string
          sucursal?: string | null
          sucursales?: string[] | null
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_events_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "service_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      club_banners: {
        Row: {
          activo: boolean
          created_at: string
          created_by: string | null
          fecha_fin: string
          fecha_inicio: string
          id: string
          imagen_url: string | null
          mensaje: string
          sucursales: string[]
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          created_at?: string
          created_by?: string | null
          fecha_fin?: string
          fecha_inicio?: string
          id?: string
          imagen_url?: string | null
          mensaje: string
          sucursales?: string[]
          titulo: string
          updated_at?: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          created_by?: string | null
          fecha_fin?: string
          fecha_inicio?: string
          id?: string
          imagen_url?: string | null
          mensaje?: string
          sucursales?: string[]
          titulo?: string
          updated_at?: string
        }
        Relationships: []
      }
      club_branches: {
        Row: {
          activo: boolean
          created_at: string
          id: string
          nombre: string
          qr_token: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          created_at?: string
          id?: string
          nombre: string
          qr_token?: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          id?: string
          nombre?: string
          qr_token?: string
        }
        Relationships: []
      }
      club_customers: {
        Row: {
          apellido: string
          auth_user_id: string | null
          avatar_url: string | null
          created_at: string
          email: string
          id: string
          nombre: string
          sucursal_preferida: string
          telefono: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          apellido: string
          auth_user_id?: string | null
          avatar_url?: string | null
          created_at?: string
          email: string
          id?: string
          nombre: string
          sucursal_preferida: string
          telefono?: string | null
          updated_at?: string
        }
        Update: {
          apellido?: string
          auth_user_id?: string | null
          avatar_url?: string | null
          created_at?: string
          email?: string
          id?: string
          nombre?: string
          sucursal_preferida?: string
          telefono?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      club_rewards: {
        Row: {
          codigo: string
          created_at: string
          customer_id: string
          estado: string
          expires_at: string | null
          id: string
          redeemed_at: string | null
          redeemed_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          codigo: string
          created_at?: string
          customer_id: string
          estado?: string
          expires_at?: string | null
          id?: string
          redeemed_at?: string | null
          redeemed_by?: string | null
          updated_at?: string
        }
        Update: {
          codigo?: string
          created_at?: string
          customer_id?: string
          estado?: string
          expires_at?: string | null
          id?: string
          redeemed_at?: string | null
          redeemed_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_rewards_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "club_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      club_settings: {
        Row: {
          clave: string
          descripcion: string | null
          updated_at: string
          valor: string
        }
        ComputedFields: never
        Insert: {
          clave: string
          descripcion?: string | null
          updated_at?: string
          valor: string
        }
        Update: {
          clave?: string
          descripcion?: string | null
          updated_at?: string
          valor?: string
        }
        Relationships: []
      }
      club_visits: {
        Row: {
          branch_id: string
          counted: boolean
          created_at: string
          customer_id: string
          id: string
          operation_number: string
          reward_id: string | null
          visited_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          counted?: boolean
          created_at?: string
          customer_id: string
          id?: string
          operation_number: string
          reward_id?: string | null
          visited_at?: string
        }
        Update: {
          branch_id?: string
          counted?: boolean
          created_at?: string
          customer_id?: string
          id?: string
          operation_number?: string
          reward_id?: string | null
          visited_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_visits_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "club_branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_visits_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "club_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      company_announcements: {
        Row: {
          active: boolean | null
          content: string | null
          created_at: string | null
          created_by: string | null
          id: string
          image_url: string | null
          sucursal: string | null
          title: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          content?: string | null
          created_at?: string | null
          created_by?: string | null
          id?: string
          image_url?: string | null
          sucursal?: string | null
          title?: string | null
          updated_at?: string | null
        }
        Update: {
          active?: boolean | null
          content?: string | null
          created_at?: string | null
          created_by?: string | null
          id?: string
          image_url?: string | null
          sucursal?: string | null
          title?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      company_documents: {
        Row: {
          created_at: string | null
          created_by: string | null
          file_url: string
          id: string
          title: string
          type: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          file_url: string
          id?: string
          title: string
          type: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          file_url?: string
          id?: string
          title?: string
          type?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      configuraciones: {
        Row: {
          clave: string
          descripcion: string | null
          id: string
          updated_at: string | null
          valor: string
        }
        ComputedFields: never
        Insert: {
          clave: string
          descripcion?: string | null
          id?: string
          updated_at?: string | null
          valor: string
        }
        Update: {
          clave?: string
          descripcion?: string | null
          id?: string
          updated_at?: string | null
          valor?: string
        }
        Relationships: []
      }
      convenio_accesos: {
        Row: {
          created_at: string
          expires_at: string
          token_hash: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string
          token_hash: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          token_hash?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      convenio_beneficios: {
        Row: {
          descripcion: string
          id: string
          orden: number
          porcentaje: number
          tipo_id: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          descripcion?: string
          id?: string
          orden?: number
          porcentaje?: number
          tipo_id: string
          titulo: string
        }
        Update: {
          descripcion?: string
          id?: string
          orden?: number
          porcentaje?: number
          tipo_id?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "convenio_beneficios_tipo_id_fkey"
            columns: ["tipo_id"]
            isOneToOne: false
            referencedRelation: "convenio_tipos"
            referencedColumns: ["id"]
          },
        ]
      }
      convenio_config: {
        Row: {
          clave: string
          valor: string
        }
        ComputedFields: never
        Insert: {
          clave: string
          valor: string
        }
        Update: {
          clave?: string
          valor?: string
        }
        Relationships: []
      }
      convenio_correos: {
        Row: {
          convenio_id: string
          created_at: string
          destinatario: string
          error: string | null
          estado: string
          id: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          convenio_id: string
          created_at?: string
          destinatario: string
          error?: string | null
          estado?: string
          id?: string
          tipo: string
        }
        Update: {
          convenio_id?: string
          created_at?: string
          destinatario?: string
          error?: string | null
          estado?: string
          id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "convenio_correos_convenio_id_fkey"
            columns: ["convenio_id"]
            isOneToOne: false
            referencedRelation: "convenios"
            referencedColumns: ["id"]
          },
        ]
      }
      convenio_firmas: {
        Row: {
          admin_cargo: string
          admin_firma: string
          admin_nombre: string
          convenio_id: string
          created_at: string
          documento_path: string
          firma_path: string
          firmante_user_id: string
          id: string
          ip: string | null
          nombre: string
          nota_texto: string
          user_agent: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          admin_cargo: string
          admin_firma: string
          admin_nombre: string
          convenio_id: string
          created_at?: string
          documento_path: string
          firma_path: string
          firmante_user_id: string
          id?: string
          ip?: string | null
          nombre: string
          nota_texto: string
          user_agent?: string | null
          version: number
        }
        Update: {
          admin_cargo?: string
          admin_firma?: string
          admin_nombre?: string
          convenio_id?: string
          created_at?: string
          documento_path?: string
          firma_path?: string
          firmante_user_id?: string
          id?: string
          ip?: string | null
          nombre?: string
          nota_texto?: string
          user_agent?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "convenio_firmas_convenio_id_fkey"
            columns: ["convenio_id"]
            isOneToOne: false
            referencedRelation: "convenios"
            referencedColumns: ["id"]
          },
        ]
      }
      convenio_historial: {
        Row: {
          convenio_id: string
          created_at: string
          detalle: NonNullable<Json>
          evento: string
          id: string
        }
        ComputedFields: never
        Insert: {
          convenio_id: string
          created_at?: string
          detalle?: NonNullable<Json>
          evento: string
          id?: string
        }
        Update: {
          convenio_id?: string
          created_at?: string
          detalle?: NonNullable<Json>
          evento?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "convenio_historial_convenio_id_fkey"
            columns: ["convenio_id"]
            isOneToOne: false
            referencedRelation: "convenios"
            referencedColumns: ["id"]
          },
        ]
      }
      convenio_miembros: {
        Row: {
          convenio_id: string
          created_at: string
          customer_id: string | null
          email: string
          estado: string
          id: string
          nombre: string | null
          origen: string
        }
        ComputedFields: never
        Insert: {
          convenio_id: string
          created_at?: string
          customer_id?: string | null
          email: string
          estado?: string
          id?: string
          nombre?: string | null
          origen?: string
        }
        Update: {
          convenio_id?: string
          created_at?: string
          customer_id?: string | null
          email?: string
          estado?: string
          id?: string
          nombre?: string | null
          origen?: string
        }
        Relationships: [
          {
            foreignKeyName: "convenio_miembros_convenio_id_fkey"
            columns: ["convenio_id"]
            isOneToOne: false
            referencedRelation: "convenios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "convenio_miembros_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "club_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      convenio_tipos: {
        Row: {
          activo: boolean
          id: string
          nombre: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          id?: string
          nombre: string
        }
        Update: {
          activo?: boolean
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      convenios: {
        Row: {
          admin_cargo: string
          admin_firma: string
          admin_nombre: string
          banner_path: string | null
          contacto_correo: string
          contacto_nombre: string
          created_at: string
          created_by: string | null
          dominios: string[]
          empresa: string
          fecha_inicio: string
          fecha_termino: string | null
          habilitado: boolean
          id: string
          logo_path: string | null
          no_renovar: boolean
          nota_texto: string
          owner_user_id: string | null
          pendiente_firma: boolean
          proxima_renovacion: string
          sucursales: string[]
          texto_bienvenida: string
          tipo_id: string | null
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          admin_cargo?: string
          admin_firma?: string
          admin_nombre: string
          banner_path?: string | null
          contacto_correo: string
          contacto_nombre: string
          created_at?: string
          created_by?: string | null
          dominios?: string[]
          empresa: string
          fecha_inicio?: string
          fecha_termino?: string | null
          habilitado?: boolean
          id?: string
          logo_path?: string | null
          no_renovar?: boolean
          nota_texto?: string
          owner_user_id?: string | null
          pendiente_firma?: boolean
          proxima_renovacion?: string
          sucursales?: string[]
          texto_bienvenida?: string
          tipo_id?: string | null
          updated_at?: string
          version?: number
        }
        Update: {
          admin_cargo?: string
          admin_firma?: string
          admin_nombre?: string
          banner_path?: string | null
          contacto_correo?: string
          contacto_nombre?: string
          created_at?: string
          created_by?: string | null
          dominios?: string[]
          empresa?: string
          fecha_inicio?: string
          fecha_termino?: string | null
          habilitado?: boolean
          id?: string
          logo_path?: string | null
          no_renovar?: boolean
          nota_texto?: string
          owner_user_id?: string | null
          pendiente_firma?: boolean
          proxima_renovacion?: string
          sucursales?: string[]
          texto_bienvenida?: string
          tipo_id?: string | null
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "convenios_tipo_id_fkey"
            columns: ["tipo_id"]
            isOneToOne: false
            referencedRelation: "convenio_tipos"
            referencedColumns: ["id"]
          },
        ]
      }
      costeo_adicionales: {
        Row: {
          actualizado: string
          aplica_en: string | null
          estado_receta: string
          nombre: string
          precio: number | null
          sku: string
          sucursal: string
          tipo_costeo: string
        }
        ComputedFields: never
        Insert: {
          actualizado?: string
          aplica_en?: string | null
          estado_receta?: string
          nombre: string
          precio?: number | null
          sku: string
          sucursal?: string
          tipo_costeo?: string
        }
        Update: {
          actualizado?: string
          aplica_en?: string | null
          estado_receta?: string
          nombre?: string
          precio?: number | null
          sku?: string
          sucursal?: string
          tipo_costeo?: string
        }
        Relationships: []
      }
      costeo_insumos: {
        Row: {
          actualizado: string
          bistrosoft_id: number | null
          costo_unidad: number
          fuente: string
          merma_pct: number
          nombre: string
          sku: string
          sucursal: string
          unidad: string
        }
        ComputedFields: never
        Insert: {
          actualizado?: string
          bistrosoft_id?: number | null
          costo_unidad: number
          fuente?: string
          merma_pct?: number
          nombre: string
          sku: string
          sucursal?: string
          unidad: string
        }
        Update: {
          actualizado?: string
          bistrosoft_id?: number | null
          costo_unidad?: number
          fuente?: string
          merma_pct?: number
          nombre?: string
          sku?: string
          sucursal?: string
          unidad?: string
        }
        Relationships: []
      }
      costeo_productos: {
        Row: {
          actualizado: string
          categoria: string | null
          costo_fijo: number | null
          estado_receta: string
          nombre: string
          precio_didi_food: number | null
          precio_mostrador: number | null
          precio_rappi: number | null
          precio_salon: number | null
          precio_uber_eats: number | null
          precio_weborders: number | null
          sku: string
          sucursal: string
          tipo_costeo: string
        }
        ComputedFields: never
        Insert: {
          actualizado?: string
          categoria?: string | null
          costo_fijo?: number | null
          estado_receta: string
          nombre: string
          precio_didi_food?: number | null
          precio_mostrador?: number | null
          precio_rappi?: number | null
          precio_salon?: number | null
          precio_uber_eats?: number | null
          precio_weborders?: number | null
          sku: string
          sucursal?: string
          tipo_costeo: string
        }
        Update: {
          actualizado?: string
          categoria?: string | null
          costo_fijo?: number | null
          estado_receta?: string
          nombre?: string
          precio_didi_food?: number | null
          precio_mostrador?: number | null
          precio_rappi?: number | null
          precio_salon?: number | null
          precio_uber_eats?: number | null
          precio_weborders?: number | null
          sku?: string
          sucursal?: string
          tipo_costeo?: string
        }
        Relationships: []
      }
      costeo_recetas: {
        Row: {
          cantidad: number
          id: number
          insumo_sku: string
          nota: string | null
          producto_sku: string
        }
        ComputedFields: never
        Insert: {
          cantidad: number
          id?: number
          insumo_sku: string
          nota?: string | null
          producto_sku: string
        }
        Update: {
          cantidad?: number
          id?: number
          insumo_sku?: string
          nota?: string | null
          producto_sku?: string
        }
        Relationships: [
          {
            foreignKeyName: "costeo_recetas_insumo_sku_fkey"
            columns: ["insumo_sku"]
            isOneToOne: false
            referencedRelation: "costeo_insumos"
            referencedColumns: ["sku"]
          },
          {
            foreignKeyName: "costeo_recetas_insumo_sku_fkey"
            columns: ["insumo_sku"]
            isOneToOne: false
            referencedRelation: "v_cadbury_costeo_insumos"
            referencedColumns: ["sku"]
          },
          {
            foreignKeyName: "costeo_recetas_insumo_sku_fkey"
            columns: ["insumo_sku"]
            isOneToOne: false
            referencedRelation: "v_cadbury_costeo_recetas"
            referencedColumns: ["insumo_sku"]
          },
          {
            foreignKeyName: "costeo_recetas_producto_sku_fkey"
            columns: ["producto_sku"]
            isOneToOne: false
            referencedRelation: "costeo_productos"
            referencedColumns: ["sku"]
          },
          {
            foreignKeyName: "costeo_recetas_producto_sku_fkey"
            columns: ["producto_sku"]
            isOneToOne: false
            referencedRelation: "v_cadbury_costeo_productos"
            referencedColumns: ["sku"]
          },
          {
            foreignKeyName: "costeo_recetas_producto_sku_fkey"
            columns: ["producto_sku"]
            isOneToOne: false
            referencedRelation: "v_cadbury_costeo_recetas"
            referencedColumns: ["producto_sku"]
          },
        ]
      }
      cotizacion_clientes: {
        Row: {
          contacto_email: string
          contacto_nombre: string
          contacto_telefono: string | null
          created_at: string
          empresa: string
          id: string
          notas: string | null
          rfc: string | null
        }
        ComputedFields: never
        Insert: {
          contacto_email: string
          contacto_nombre: string
          contacto_telefono?: string | null
          created_at?: string
          empresa: string
          id?: string
          notas?: string | null
          rfc?: string | null
        }
        Update: {
          contacto_email?: string
          contacto_nombre?: string
          contacto_telefono?: string | null
          created_at?: string
          empresa?: string
          id?: string
          notas?: string | null
          rfc?: string | null
        }
        Relationships: []
      }
      cotizacion_items: {
        Row: {
          cantidad: number
          cotizacion_id: string
          dia: number | null
          id: string
          nombre_producto: string
          orden: number
          precio_unitario: number
          subtotal: number | null
        }
        ComputedFields: never
        Insert: {
          cantidad?: number
          cotizacion_id: string
          dia?: number | null
          id?: string
          nombre_producto: string
          orden?: number
          precio_unitario: number
          subtotal?: never
        }
        Update: {
          cantidad?: number
          cotizacion_id?: string
          dia?: number | null
          id?: string
          nombre_producto?: string
          orden?: number
          precio_unitario?: number
          subtotal?: never
        }
        Relationships: [
          {
            foreignKeyName: "cotizacion_items_cotizacion_id_fkey"
            columns: ["cotizacion_id"]
            isOneToOne: false
            referencedRelation: "cotizaciones"
            referencedColumns: ["id"]
          },
        ]
      }
      cotizaciones: {
        Row: {
          cargo_servicio: number
          cliente_id: string | null
          cliente_nombre: string | null
          cliente_telefono: string | null
          created_at: string
          created_by: string | null
          descuento_porcentaje: number
          estado: string
          fecha_emision: string
          fecha_evento: string | null
          folio: string
          hora_evento: string | null
          id: string
          iva_porcentaje: number
          monto_descuento: number
          monto_iva: number
          notas_cliente: string | null
          notas_internas: string | null
          num_pax: number
          subtotal: number
          sucursal: string
          tipo_evento: string | null
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cargo_servicio?: number
          cliente_id?: string | null
          cliente_nombre?: string | null
          cliente_telefono?: string | null
          created_at?: string
          created_by?: string | null
          descuento_porcentaje?: number
          estado?: string
          fecha_emision?: string
          fecha_evento?: string | null
          folio: string
          hora_evento?: string | null
          id?: string
          iva_porcentaje?: number
          monto_descuento?: number
          monto_iva?: number
          notas_cliente?: string | null
          notas_internas?: string | null
          num_pax?: number
          subtotal?: number
          sucursal: string
          tipo_evento?: string | null
          total?: number
          updated_at?: string
        }
        Update: {
          cargo_servicio?: number
          cliente_id?: string | null
          cliente_nombre?: string | null
          cliente_telefono?: string | null
          created_at?: string
          created_by?: string | null
          descuento_porcentaje?: number
          estado?: string
          fecha_emision?: string
          fecha_evento?: string | null
          folio?: string
          hora_evento?: string | null
          id?: string
          iva_porcentaje?: number
          monto_descuento?: number
          monto_iva?: number
          notas_cliente?: string | null
          notas_internas?: string | null
          num_pax?: number
          subtotal?: number
          sucursal?: string
          tipo_evento?: string | null
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cotizaciones_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "cotizacion_clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      deductions: {
        Row: {
          advance_id: string | null
          aplicado: boolean | null
          concepto: string
          created_at: string | null
          created_by: string | null
          employee_id: string
          fecha: string | null
          id: string
          monto: number
          payroll_id: string | null
        }
        ComputedFields: never
        Insert: {
          advance_id?: string | null
          aplicado?: boolean | null
          concepto: string
          created_at?: string | null
          created_by?: string | null
          employee_id: string
          fecha?: string | null
          id?: string
          monto: number
          payroll_id?: string | null
        }
        Update: {
          advance_id?: string | null
          aplicado?: boolean | null
          concepto?: string
          created_at?: string | null
          created_by?: string | null
          employee_id?: string
          fecha?: string | null
          id?: string
          monto?: number
          payroll_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deductions_advance_id_fkey"
            columns: ["advance_id"]
            isOneToOne: false
            referencedRelation: "advances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deductions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deductions_payroll_id_fkey"
            columns: ["payroll_id"]
            isOneToOne: false
            referencedRelation: "payroll"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      employee_requests: {
        Row: {
          approval_comment: string | null
          created_at: string | null
          details: Json | null
          employee_id: string
          file_url: string | null
          id: string
          reject_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          type: string
        }
        ComputedFields: never
        Insert: {
          approval_comment?: string | null
          created_at?: string | null
          details?: Json | null
          employee_id: string
          file_url?: string | null
          id?: string
          reject_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          type: string
        }
        Update: {
          approval_comment?: string | null
          created_at?: string | null
          details?: Json | null
          employee_id?: string
          file_url?: string | null
          id?: string
          reject_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          activo: boolean | null
          apellido: string | null
          archivo_identificacion_url: string | null
          asistencia_requerida: boolean
          auth_user_id: string | null
          avatar_url: string | null
          banco: string | null
          banco_tarjeta: string | null
          bono_productividad: number | null
          bono_puntualidad: number | null
          bono_ventas: boolean | null
          bono_ventas_porcentaje: number | null
          comentarios: string | null
          comprobante_domicilio_url: string | null
          contacto_emergencia_1_nombre: string | null
          contacto_emergencia_1_parentesco: string | null
          contacto_emergencia_1_telefono: string | null
          contacto_emergencia_2_nombre: string | null
          contacto_emergencia_2_parentesco: string | null
          contacto_emergencia_2_telefono: string | null
          contrato_firmado_url: string | null
          created_at: string | null
          cuenta_bancaria: string | null
          curp: string | null
          direccion: string | null
          email: string | null
          employee_number: number | null
          es_lider_sucursal: boolean
          estado_salud: string | null
          fecha_fin_contrato: string | null
          fecha_ingreso: string
          fecha_nacimiento: string | null
          google_sheet_row_id: string | null
          hora_entrada: string | null
          hora_salida: string | null
          horario: string | null
          horarios_por_dia: Json | null
          id: string
          last_synced_at: string | null
          nombre: string
          nss: string | null
          numero_identificacion: string | null
          portal_blocked: boolean
          propinas_promedio: number | null
          puede_cargar_compras: boolean
          puede_comprar_insumos: boolean
          puede_generar_cotizaciones: boolean
          puede_pedir_insumos: boolean
          puede_ver_proveedores: boolean
          puesto: string
          rfc: string | null
          salario_declarado_imss: number | null
          salario_diario: number | null
          salario_mensual: number
          sin_nomina: boolean
          sucursal: string
          tarjeta: string | null
          telefono: string | null
          tipo_contratacion: string | null
          tipo_identificacion: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean | null
          apellido?: string | null
          archivo_identificacion_url?: string | null
          asistencia_requerida?: boolean
          auth_user_id?: string | null
          avatar_url?: string | null
          banco?: string | null
          banco_tarjeta?: string | null
          bono_productividad?: number | null
          bono_puntualidad?: number | null
          bono_ventas?: boolean | null
          bono_ventas_porcentaje?: number | null
          comentarios?: string | null
          comprobante_domicilio_url?: string | null
          contacto_emergencia_1_nombre?: string | null
          contacto_emergencia_1_parentesco?: string | null
          contacto_emergencia_1_telefono?: string | null
          contacto_emergencia_2_nombre?: string | null
          contacto_emergencia_2_parentesco?: string | null
          contacto_emergencia_2_telefono?: string | null
          contrato_firmado_url?: string | null
          created_at?: string | null
          cuenta_bancaria?: string | null
          curp?: string | null
          direccion?: string | null
          email?: string | null
          employee_number?: number | null
          es_lider_sucursal?: boolean
          estado_salud?: string | null
          fecha_fin_contrato?: string | null
          fecha_ingreso: string
          fecha_nacimiento?: string | null
          google_sheet_row_id?: string | null
          hora_entrada?: string | null
          hora_salida?: string | null
          horario?: string | null
          horarios_por_dia?: Json | null
          id?: string
          last_synced_at?: string | null
          nombre: string
          nss?: string | null
          numero_identificacion?: string | null
          portal_blocked?: boolean
          propinas_promedio?: number | null
          puede_cargar_compras?: boolean
          puede_comprar_insumos?: boolean
          puede_generar_cotizaciones?: boolean
          puede_pedir_insumos?: boolean
          puede_ver_proveedores?: boolean
          puesto: string
          rfc?: string | null
          salario_declarado_imss?: number | null
          salario_diario?: never
          salario_mensual: number
          sin_nomina?: boolean
          sucursal: string
          tarjeta?: string | null
          telefono?: string | null
          tipo_contratacion?: string | null
          tipo_identificacion?: string | null
          updated_at?: string | null
        }
        Update: {
          activo?: boolean | null
          apellido?: string | null
          archivo_identificacion_url?: string | null
          asistencia_requerida?: boolean
          auth_user_id?: string | null
          avatar_url?: string | null
          banco?: string | null
          banco_tarjeta?: string | null
          bono_productividad?: number | null
          bono_puntualidad?: number | null
          bono_ventas?: boolean | null
          bono_ventas_porcentaje?: number | null
          comentarios?: string | null
          comprobante_domicilio_url?: string | null
          contacto_emergencia_1_nombre?: string | null
          contacto_emergencia_1_parentesco?: string | null
          contacto_emergencia_1_telefono?: string | null
          contacto_emergencia_2_nombre?: string | null
          contacto_emergencia_2_parentesco?: string | null
          contacto_emergencia_2_telefono?: string | null
          contrato_firmado_url?: string | null
          created_at?: string | null
          cuenta_bancaria?: string | null
          curp?: string | null
          direccion?: string | null
          email?: string | null
          employee_number?: number | null
          es_lider_sucursal?: boolean
          estado_salud?: string | null
          fecha_fin_contrato?: string | null
          fecha_ingreso?: string
          fecha_nacimiento?: string | null
          google_sheet_row_id?: string | null
          hora_entrada?: string | null
          hora_salida?: string | null
          horario?: string | null
          horarios_por_dia?: Json | null
          id?: string
          last_synced_at?: string | null
          nombre?: string
          nss?: string | null
          numero_identificacion?: string | null
          portal_blocked?: boolean
          propinas_promedio?: number | null
          puede_cargar_compras?: boolean
          puede_comprar_insumos?: boolean
          puede_generar_cotizaciones?: boolean
          puede_pedir_insumos?: boolean
          puede_ver_proveedores?: boolean
          puesto?: string
          rfc?: string | null
          salario_declarado_imss?: number | null
          salario_diario?: never
          salario_mensual?: number
          sin_nomina?: boolean
          sucursal?: string
          tarjeta?: string | null
          telefono?: string | null
          tipo_contratacion?: string | null
          tipo_identificacion?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      employer_payment_allocations: {
        Row: {
          created_at: string
          employee_id: string
          id: string
          monto: number
          payment_id: string
          salario_declarado: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id: string
          id?: string
          monto: number
          payment_id: string
          salario_declarado?: number
        }
        Update: {
          created_at?: string
          employee_id?: string
          id?: string
          monto?: number
          payment_id?: string
          salario_declarado?: number
        }
        Relationships: [
          {
            foreignKeyName: "employer_payment_allocations_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employer_payment_allocations_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "employer_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      employer_payments: {
        Row: {
          comprobante_path: string | null
          conceptos: NonNullable<Json>
          created_at: string
          created_by: string | null
          distribuir_todos: boolean
          fecha_pago: string
          folio: string | null
          id: string
          institucion: string
          notas: string | null
          periodo_cubierto: string | null
          periodo_recibo: string
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          comprobante_path?: string | null
          conceptos?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          distribuir_todos?: boolean
          fecha_pago: string
          folio?: string | null
          id?: string
          institucion: string
          notas?: string | null
          periodo_cubierto?: string | null
          periodo_recibo: string
          total: number
          updated_at?: string
        }
        Update: {
          comprobante_path?: string | null
          conceptos?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          distribuir_todos?: boolean
          fecha_pago?: string
          folio?: string | null
          id?: string
          institucion?: string
          notas?: string | null
          periodo_cubierto?: string | null
          periodo_recibo?: string
          total?: number
          updated_at?: string
        }
        Relationships: []
      }
      feedback_comments: {
        Row: {
          comentario: string
          created_at: string
          id: string
          imagen_url: string | null
          leido: boolean
          leido_at: string | null
          leido_por: string | null
          nombre: string | null
          sucursal: string
          telefono: string | null
        }
        ComputedFields: never
        Insert: {
          comentario: string
          created_at?: string
          id?: string
          imagen_url?: string | null
          leido?: boolean
          leido_at?: string | null
          leido_por?: string | null
          nombre?: string | null
          sucursal: string
          telefono?: string | null
        }
        Update: {
          comentario?: string
          created_at?: string
          id?: string
          imagen_url?: string | null
          leido?: boolean
          leido_at?: string | null
          leido_por?: string | null
          nombre?: string | null
          sucursal?: string
          telefono?: string | null
        }
        Relationships: []
      }
      holidays: {
        Row: {
          created_at: string
          created_by: string | null
          descripcion: string | null
          fecha: string
          id: string
          nombre: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          descripcion?: string | null
          fecha: string
          id?: string
          nombre: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          descripcion?: string | null
          fecha?: string
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      inventory_ticket_movements: {
        Row: {
          cantidad: number
          created_at: string
          created_by: string | null
          id: string
          ok: boolean
          shopify_location_id: string | null
          shopify_result: string | null
          sucursal: string
          supply_item_id: string
          ticket_id: string
          ticket_item_id: string | null
        }
        ComputedFields: never
        Insert: {
          cantidad: number
          created_at?: string
          created_by?: string | null
          id?: string
          ok?: boolean
          shopify_location_id?: string | null
          shopify_result?: string | null
          sucursal: string
          supply_item_id: string
          ticket_id: string
          ticket_item_id?: string | null
        }
        Update: {
          cantidad?: number
          created_at?: string
          created_by?: string | null
          id?: string
          ok?: boolean
          shopify_location_id?: string | null
          shopify_result?: string | null
          sucursal?: string
          supply_item_id?: string
          ticket_id?: string
          ticket_item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_ticket_movements_supply_item_id_fkey"
            columns: ["supply_item_id"]
            isOneToOne: false
            referencedRelation: "supply_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_ticket_movements_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "purchase_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      kudos: {
        Row: {
          category: string
          created_at: string
          from_employee_id: string
          hidden: boolean
          hidden_at: string | null
          hidden_by: string | null
          hidden_reason: string | null
          id: string
          message: string
          notify_manager: boolean
          to_employee_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          from_employee_id: string
          hidden?: boolean
          hidden_at?: string | null
          hidden_by?: string | null
          hidden_reason?: string | null
          id?: string
          message: string
          notify_manager?: boolean
          to_employee_id: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          from_employee_id?: string
          hidden?: boolean
          hidden_at?: string | null
          hidden_by?: string | null
          hidden_reason?: string | null
          id?: string
          message?: string
          notify_manager?: boolean
          to_employee_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kudos_from_employee_id_fkey"
            columns: ["from_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kudos_to_employee_id_fkey"
            columns: ["to_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      leader_checklist_checks: {
        Row: {
          checked_at: string
          comentario: string | null
          employee_id: string
          id: string
          item_id: string
          periodo_inicio: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          comentario?: string | null
          employee_id: string
          id?: string
          item_id: string
          periodo_inicio: string
        }
        Update: {
          checked_at?: string
          comentario?: string | null
          employee_id?: string
          id?: string
          item_id?: string
          periodo_inicio?: string
        }
        Relationships: [
          {
            foreignKeyName: "leader_checklist_checks_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leader_checklist_checks_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "leader_checklist_items"
            referencedColumns: ["id"]
          },
        ]
      }
      leader_checklist_items: {
        Row: {
          activo: boolean
          created_at: string
          frecuencia: string
          id: string
          orden: number
          texto: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          created_at?: string
          frecuencia?: string
          id?: string
          orden?: number
          texto: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          frecuencia?: string
          id?: string
          orden?: number
          texto?: string
        }
        Relationships: []
      }
      liquidaciones: {
        Row: {
          aguinaldo_proporcional: number
          aprobado_at: string | null
          aprobado_por: string | null
          comentarios: string | null
          created_at: string | null
          created_by: string | null
          dias_trabajados_periodo: number
          dias_vacaciones_pendientes: number
          documento_firmado_at: string | null
          documento_firmado_url: string | null
          employee_id: string
          estado: string
          fecha_liquidacion: string
          id: string
          indemnizacion_3_meses: number
          pdf_url: string | null
          prima_antiguedad: number
          prima_vacacional: number
          rechazado_motivo: string | null
          salario_diario: number
          salario_proporcional: number
          tipo: string
          total_liquidacion: number
          vacaciones_monto: number
        }
        ComputedFields: never
        Insert: {
          aguinaldo_proporcional?: number
          aprobado_at?: string | null
          aprobado_por?: string | null
          comentarios?: string | null
          created_at?: string | null
          created_by?: string | null
          dias_trabajados_periodo?: number
          dias_vacaciones_pendientes?: number
          documento_firmado_at?: string | null
          documento_firmado_url?: string | null
          employee_id: string
          estado?: string
          fecha_liquidacion?: string
          id?: string
          indemnizacion_3_meses?: number
          pdf_url?: string | null
          prima_antiguedad?: number
          prima_vacacional?: number
          rechazado_motivo?: string | null
          salario_diario?: number
          salario_proporcional?: number
          tipo: string
          total_liquidacion?: number
          vacaciones_monto?: number
        }
        Update: {
          aguinaldo_proporcional?: number
          aprobado_at?: string | null
          aprobado_por?: string | null
          comentarios?: string | null
          created_at?: string | null
          created_by?: string | null
          dias_trabajados_periodo?: number
          dias_vacaciones_pendientes?: number
          documento_firmado_at?: string | null
          documento_firmado_url?: string | null
          employee_id?: string
          estado?: string
          fecha_liquidacion?: string
          id?: string
          indemnizacion_3_meses?: number
          pdf_url?: string | null
          prima_antiguedad?: number
          prima_vacacional?: number
          rechazado_motivo?: string | null
          salario_diario?: number
          salario_proporcional?: number
          tipo?: string
          total_liquidacion?: number
          vacaciones_monto?: number
        }
        Relationships: [
          {
            foreignKeyName: "liquidaciones_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_items: {
        Row: {
          activo: boolean
          categoria: string
          created_at: string
          id: string
          nombre: string
          precio: number
          subcategoria: string | null
          sucursal: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          categoria: string
          created_at?: string
          id?: string
          nombre: string
          precio: number
          subcategoria?: string | null
          sucursal?: string | null
        }
        Update: {
          activo?: boolean
          categoria?: string
          created_at?: string
          id?: string
          nombre?: string
          precio?: number
          subcategoria?: string | null
          sucursal?: string | null
        }
        Relationships: []
      }
      merma_conteos: {
        Row: {
          articulo_id: string
          articulo_nombre: string
          created_at: string
          employee_id: string | null
          fecha: string
          guardado: number
          horneado: number
          id: string
          sobrante: number
          sobrante_inicio: number
          sucursal: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          articulo_id: string
          articulo_nombre: string
          created_at?: string
          employee_id?: string | null
          fecha: string
          guardado?: number
          horneado?: number
          id?: string
          sobrante?: number
          sobrante_inicio?: number
          sucursal: string
          tipo: string
          updated_at?: string
        }
        Update: {
          articulo_id?: string
          articulo_nombre?: string
          created_at?: string
          employee_id?: string | null
          fecha?: string
          guardado?: number
          horneado?: number
          id?: string
          sobrante?: number
          sobrante_inicio?: number
          sucursal?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: []
      }
      merma_registros: {
        Row: {
          articulo_id: string
          articulo_nombre: string
          cantidad: number
          created_at: string
          employee_id: string | null
          fecha: string
          id: string
          nota: string | null
          sucursal: string
        }
        ComputedFields: never
        Insert: {
          articulo_id: string
          articulo_nombre: string
          cantidad: number
          created_at?: string
          employee_id?: string | null
          fecha: string
          id?: string
          nota?: string | null
          sucursal: string
        }
        Update: {
          articulo_id?: string
          articulo_nombre?: string
          cantidad?: number
          created_at?: string
          employee_id?: string | null
          fecha?: string
          id?: string
          nota?: string | null
          sucursal?: string
        }
        Relationships: []
      }
      payroll: {
        Row: {
          adelantos: number | null
          aguinaldo: number | null
          aguinaldo_fecha_pago: string | null
          aguinaldo_pagado: boolean | null
          aguinaldo_pagado_por: string | null
          bono_productividad_comentario: string | null
          bono_productividad_descuento_pct: number
          bono_productividad_excluido: boolean
          bono_productividad_monto: number | null
          bono_productividad_override_manual: boolean
          bono_puntualidad_comentario: string | null
          bono_puntualidad_descuento_pct: number
          bono_puntualidad_excluido: boolean
          bono_puntualidad_monto: number | null
          bono_puntualidad_override_manual: boolean
          bonos: number | null
          comentarios: string | null
          created_at: string | null
          descuentos: number | null
          dias_trabajados: number
          employee_id: string
          fecha_fin: string
          fecha_inicio: string
          fecha_pago: string | null
          forma_pago: string | null
          id: string
          origen_pago: string | null
          pagado: boolean | null
          pagado_por: string | null
          periodo: string
          salario_quincenal_calculado: number
          total_pagar: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          adelantos?: number | null
          aguinaldo?: number | null
          aguinaldo_fecha_pago?: string | null
          aguinaldo_pagado?: boolean | null
          aguinaldo_pagado_por?: string | null
          bono_productividad_comentario?: string | null
          bono_productividad_descuento_pct?: number
          bono_productividad_excluido?: boolean
          bono_productividad_monto?: number | null
          bono_productividad_override_manual?: boolean
          bono_puntualidad_comentario?: string | null
          bono_puntualidad_descuento_pct?: number
          bono_puntualidad_excluido?: boolean
          bono_puntualidad_monto?: number | null
          bono_puntualidad_override_manual?: boolean
          bonos?: number | null
          comentarios?: string | null
          created_at?: string | null
          descuentos?: number | null
          dias_trabajados?: number
          employee_id: string
          fecha_fin: string
          fecha_inicio: string
          fecha_pago?: string | null
          forma_pago?: string | null
          id?: string
          origen_pago?: string | null
          pagado?: boolean | null
          pagado_por?: string | null
          periodo: string
          salario_quincenal_calculado: number
          total_pagar: number
          updated_at?: string | null
        }
        Update: {
          adelantos?: number | null
          aguinaldo?: number | null
          aguinaldo_fecha_pago?: string | null
          aguinaldo_pagado?: boolean | null
          aguinaldo_pagado_por?: string | null
          bono_productividad_comentario?: string | null
          bono_productividad_descuento_pct?: number
          bono_productividad_excluido?: boolean
          bono_productividad_monto?: number | null
          bono_productividad_override_manual?: boolean
          bono_puntualidad_comentario?: string | null
          bono_puntualidad_descuento_pct?: number
          bono_puntualidad_excluido?: boolean
          bono_puntualidad_monto?: number | null
          bono_puntualidad_override_manual?: boolean
          bonos?: number | null
          comentarios?: string | null
          created_at?: string | null
          descuentos?: number | null
          dias_trabajados?: number
          employee_id?: string
          fecha_fin?: string
          fecha_inicio?: string
          fecha_pago?: string | null
          forma_pago?: string | null
          id?: string
          origen_pago?: string | null
          pagado?: boolean | null
          pagado_por?: string | null
          periodo?: string
          salario_quincenal_calculado?: number
          total_pagar?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payroll_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_logins: {
        Row: {
          employee_id: string
          id: string
          logged_in_at: string
        }
        ComputedFields: never
        Insert: {
          employee_id: string
          id?: string
          logged_in_at?: string
        }
        Update: {
          employee_id?: string
          id?: string
          logged_in_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_logins_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_popups: {
        Row: {
          activo: boolean
          created_at: string
          created_by: string | null
          emoji: string
          fecha_fin: string
          fecha_inicio: string
          id: string
          mensaje: string
          sucursales: string[]
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          created_at?: string
          created_by?: string | null
          emoji?: string
          fecha_fin: string
          fecha_inicio: string
          id?: string
          mensaje: string
          sucursales?: string[]
          titulo: string
          updated_at?: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          created_by?: string | null
          emoji?: string
          fecha_fin?: string
          fecha_inicio?: string
          id?: string
          mensaje?: string
          sucursales?: string[]
          titulo?: string
          updated_at?: string
        }
        Relationships: []
      }
      purchase_ticket_allocations: {
        Row: {
          created_at: string
          id: string
          importe: number
          porcentaje: number
          sucursal: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          importe?: number
          porcentaje?: number
          sucursal: string
          ticket_id: string
        }
        Update: {
          created_at?: string
          id?: string
          importe?: number
          porcentaje?: number
          sucursal?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_ticket_allocations_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "purchase_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_ticket_items: {
        Row: {
          cantidad: number
          contenido: number | null
          costeo_articulo_id: number | null
          costeo_estado: string | null
          costeo_mensaje: string | null
          costeo_relacionado_id: number | null
          created_at: string
          descripcion: string
          id: string
          importe: number
          no_es_insumo: boolean
          orden: number
          reparto: Json | null
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          cantidad?: number
          contenido?: number | null
          costeo_articulo_id?: number | null
          costeo_estado?: string | null
          costeo_mensaje?: string | null
          costeo_relacionado_id?: number | null
          created_at?: string
          descripcion: string
          id?: string
          importe?: number
          no_es_insumo?: boolean
          orden?: number
          reparto?: Json | null
          ticket_id: string
        }
        Update: {
          cantidad?: number
          contenido?: number | null
          costeo_articulo_id?: number | null
          costeo_estado?: string | null
          costeo_mensaje?: string | null
          costeo_relacionado_id?: number | null
          created_at?: string
          descripcion?: string
          id?: string
          importe?: number
          no_es_insumo?: boolean
          orden?: number
          reparto?: Json | null
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_ticket_items_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "purchase_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_tickets: {
        Row: {
          aprobado_at: string | null
          aprobado_por: string | null
          capturado_por: string | null
          capturado_por_user: string | null
          costeo_documento_id: number | null
          costeo_error: string | null
          created_at: string
          es_gasto_general: boolean
          estado: string
          fecha_ticket: string
          id: string
          imagen_url: string | null
          inventario_enviado_at: string | null
          notas: string | null
          numero_ticket: string | null
          proveedor: string
          raw_text: string | null
          rechazo_nota: string | null
          sucursal: string
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aprobado_at?: string | null
          aprobado_por?: string | null
          capturado_por?: string | null
          capturado_por_user?: string | null
          costeo_documento_id?: number | null
          costeo_error?: string | null
          created_at?: string
          es_gasto_general?: boolean
          estado?: string
          fecha_ticket: string
          id?: string
          imagen_url?: string | null
          inventario_enviado_at?: string | null
          notas?: string | null
          numero_ticket?: string | null
          proveedor?: string
          raw_text?: string | null
          rechazo_nota?: string | null
          sucursal: string
          total?: number
          updated_at?: string
        }
        Update: {
          aprobado_at?: string | null
          aprobado_por?: string | null
          capturado_por?: string | null
          capturado_por_user?: string | null
          costeo_documento_id?: number | null
          costeo_error?: string | null
          created_at?: string
          es_gasto_general?: boolean
          estado?: string
          fecha_ticket?: string
          id?: string
          imagen_url?: string | null
          inventario_enviado_at?: string | null
          notas?: string | null
          numero_ticket?: string | null
          proveedor?: string
          raw_text?: string | null
          rechazo_nota?: string | null
          sucursal?: string
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_tickets_capturado_por_fkey"
            columns: ["capturado_por"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      recommendation_letters: {
        Row: {
          created_at: string
          created_by: string | null
          employee_id: string
          fecha_carta: string
          fecha_fin: string | null
          fecha_inicio: string
          firma_imagen: string | null
          firmante_cargo: string | null
          firmante_nombre: string
          id: string
          puesto: string | null
          texto: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          employee_id: string
          fecha_carta: string
          fecha_fin?: string | null
          fecha_inicio: string
          firma_imagen?: string | null
          firmante_cargo?: string | null
          firmante_nombre: string
          id?: string
          puesto?: string | null
          texto: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          employee_id?: string
          fecha_carta?: string
          fecha_fin?: string | null
          fecha_inicio?: string
          firma_imagen?: string | null
          firmante_cargo?: string | null
          firmante_nombre?: string
          id?: string
          puesto?: string | null
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "recommendation_letters_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_history: {
        Row: {
          aprobado_at: string | null
          aprobado_por: string | null
          aprobado_por_id: string | null
          bono_productividad_anterior: number | null
          bono_productividad_nuevo: number | null
          bono_puntualidad_anterior: number | null
          bono_puntualidad_nuevo: number | null
          bono_ventas_anterior: boolean | null
          bono_ventas_nuevo: boolean | null
          bono_ventas_porcentaje_anterior: number | null
          bono_ventas_porcentaje_nuevo: number | null
          created_at: string | null
          employee_id: string
          estado: string
          fecha: string
          id: string
          motivo: string | null
          rechazado_motivo: string | null
          salario_anterior: number
          salario_nuevo: number
        }
        ComputedFields: never
        Insert: {
          aprobado_at?: string | null
          aprobado_por?: string | null
          aprobado_por_id?: string | null
          bono_productividad_anterior?: number | null
          bono_productividad_nuevo?: number | null
          bono_puntualidad_anterior?: number | null
          bono_puntualidad_nuevo?: number | null
          bono_ventas_anterior?: boolean | null
          bono_ventas_nuevo?: boolean | null
          bono_ventas_porcentaje_anterior?: number | null
          bono_ventas_porcentaje_nuevo?: number | null
          created_at?: string | null
          employee_id: string
          estado?: string
          fecha?: string
          id?: string
          motivo?: string | null
          rechazado_motivo?: string | null
          salario_anterior: number
          salario_nuevo: number
        }
        Update: {
          aprobado_at?: string | null
          aprobado_por?: string | null
          aprobado_por_id?: string | null
          bono_productividad_anterior?: number | null
          bono_productividad_nuevo?: number | null
          bono_puntualidad_anterior?: number | null
          bono_puntualidad_nuevo?: number | null
          bono_ventas_anterior?: boolean | null
          bono_ventas_nuevo?: boolean | null
          bono_ventas_porcentaje_anterior?: number | null
          bono_ventas_porcentaje_nuevo?: number | null
          created_at?: string | null
          employee_id?: string
          estado?: string
          fecha?: string
          id?: string
          motivo?: string | null
          rechazado_motivo?: string | null
          salario_anterior?: number
          salario_nuevo?: number
        }
        Relationships: [
          {
            foreignKeyName: "salary_history_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      service_providers: {
        Row: {
          celular: string | null
          created_at: string
          created_by: string
          created_by_nombre: string
          email: string | null
          id: string
          nombre: string
          nota: string | null
          profesion: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          celular?: string | null
          created_at?: string
          created_by?: string
          created_by_nombre?: string
          email?: string | null
          id?: string
          nombre: string
          nota?: string | null
          profesion: string
          updated_at?: string
        }
        Update: {
          celular?: string | null
          created_at?: string
          created_by?: string
          created_by_nombre?: string
          email?: string | null
          id?: string
          nombre?: string
          nota?: string | null
          profesion?: string
          updated_at?: string
        }
        Relationships: []
      }
      sucursales: {
        Row: {
          activo: boolean | null
          costeo_ubicacion_id: string | null
          created_at: string | null
          direccion: string | null
          id: string
          incidencias_en_recibo_desde: string | null
          iniciales: string | null
          latitud: number | null
          longitud: number | null
          nombre: string
          qr_code: string | null
          radio_metros: number | null
          shopify_location_id: string | null
          telefono: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean | null
          costeo_ubicacion_id?: string | null
          created_at?: string | null
          direccion?: string | null
          id?: string
          incidencias_en_recibo_desde?: string | null
          iniciales?: string | null
          latitud?: number | null
          longitud?: number | null
          nombre: string
          qr_code?: string | null
          radio_metros?: number | null
          shopify_location_id?: string | null
          telefono?: string | null
        }
        Update: {
          activo?: boolean | null
          costeo_ubicacion_id?: string | null
          created_at?: string | null
          direccion?: string | null
          id?: string
          incidencias_en_recibo_desde?: string | null
          iniciales?: string | null
          latitud?: number | null
          longitud?: number | null
          nombre?: string
          qr_code?: string | null
          radio_metros?: number | null
          shopify_location_id?: string | null
          telefono?: string | null
        }
        Relationships: []
      }
      suppliers: {
        Row: {
          activo: boolean
          contacto_email: string | null
          created_at: string
          cutoff_day_of_week: number | null
          id: string
          nombre: string
          telefono: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          contacto_email?: string | null
          created_at?: string
          cutoff_day_of_week?: number | null
          id?: string
          nombre: string
          telefono?: string | null
        }
        Update: {
          activo?: boolean
          contacto_email?: string | null
          created_at?: string
          cutoff_day_of_week?: number | null
          id?: string
          nombre?: string
          telefono?: string | null
        }
        Relationships: []
      }
      supply_consolidations: {
        Row: {
          created_at: string
          created_by: string | null
          enviado_at: string | null
          estado: string
          id: string
          recipient_email: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          enviado_at?: string | null
          estado?: string
          id?: string
          recipient_email?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          enviado_at?: string | null
          estado?: string
          id?: string
          recipient_email?: string | null
        }
        Relationships: []
      }
      supply_inventory: {
        Row: {
          stock: number | null
          sucursal: string
          supply_item_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          stock?: number | null
          sucursal: string
          supply_item_id: string
          updated_at?: string
        }
        Update: {
          stock?: number | null
          sucursal?: string
          supply_item_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supply_inventory_supply_item_id_fkey"
            columns: ["supply_item_id"]
            isOneToOne: false
            referencedRelation: "supply_items"
            referencedColumns: ["id"]
          },
        ]
      }
      supply_inventory_sync_log: {
        Row: {
          error: string | null
          finished_at: string | null
          id: string
          items_updated: number
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          error?: string | null
          finished_at?: string | null
          id?: string
          items_updated?: number
          started_at?: string
          status?: string
        }
        Update: {
          error?: string | null
          finished_at?: string | null
          id?: string
          items_updated?: number
          started_at?: string
          status?: string
        }
        Relationships: []
      }
      supply_item_minimums: {
        Row: {
          minimo: number
          sucursal: string
          supply_item_id: string
        }
        ComputedFields: never
        Insert: {
          minimo?: number
          sucursal: string
          supply_item_id: string
        }
        Update: {
          minimo?: number
          sucursal?: string
          supply_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supply_item_minimums_supply_item_id_fkey"
            columns: ["supply_item_id"]
            isOneToOne: false
            referencedRelation: "supply_items"
            referencedColumns: ["id"]
          },
        ]
      }
      supply_item_presentations: {
        Row: {
          activo: boolean
          created_at: string
          created_by: string | null
          factor_base: number
          id: string
          marca: string | null
          nombre: string
          precio: number | null
          revisada: boolean
          supply_item_id: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          created_at?: string
          created_by?: string | null
          factor_base: number
          id?: string
          marca?: string | null
          nombre: string
          precio?: number | null
          revisada?: boolean
          supply_item_id: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          created_by?: string | null
          factor_base?: number
          id?: string
          marca?: string | null
          nombre?: string
          precio?: number | null
          revisada?: boolean
          supply_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supply_item_presentations_supply_item_id_fkey"
            columns: ["supply_item_id"]
            isOneToOne: false
            referencedRelation: "supply_items"
            referencedColumns: ["id"]
          },
        ]
      }
      supply_items: {
        Row: {
          activo: boolean
          costeo_articulo_id: number | null
          costeo_comprable: boolean
          costeo_sku: string | null
          created_at: string
          id: string
          nombre: string
          orden: number
          reemplazado_por: string | null
          repetido_de: string | null
          shopify_sku: string | null
          supplier_id: string | null
          unidad_base: string | null
          unidades_permitidas: string[]
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          costeo_articulo_id?: number | null
          costeo_comprable?: boolean
          costeo_sku?: string | null
          created_at?: string
          id?: string
          nombre: string
          orden?: number
          reemplazado_por?: string | null
          repetido_de?: string | null
          shopify_sku?: string | null
          supplier_id?: string | null
          unidad_base?: string | null
          unidades_permitidas?: string[]
        }
        Update: {
          activo?: boolean
          costeo_articulo_id?: number | null
          costeo_comprable?: boolean
          costeo_sku?: string | null
          created_at?: string
          id?: string
          nombre?: string
          orden?: number
          reemplazado_por?: string | null
          repetido_de?: string | null
          shopify_sku?: string | null
          supplier_id?: string | null
          unidad_base?: string | null
          unidades_permitidas?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "supply_items_reemplazado_por_fkey"
            columns: ["reemplazado_por"]
            isOneToOne: false
            referencedRelation: "supply_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supply_items_repetido_de_fkey"
            columns: ["repetido_de"]
            isOneToOne: false
            referencedRelation: "supply_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supply_items_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supply_order_items: {
        Row: {
          cantidad: number
          cantidad_comprada: number | null
          cantidad_recibida: number | null
          comprado: boolean
          comprado_at: string | null
          comprado_por: string | null
          created_at: string
          estado: string
          id: string
          nota_compra: string | null
          order_id: string
          presentacion_id: string | null
          recibido_at: string | null
          recibido_por: string | null
          stock_enviado_at: string | null
          stock_por_ticket: string | null
          stock_resultado: string | null
          supply_item_id: string
          unidad: string
        }
        ComputedFields: never
        Insert: {
          cantidad: number
          cantidad_comprada?: number | null
          cantidad_recibida?: number | null
          comprado?: boolean
          comprado_at?: string | null
          comprado_por?: string | null
          created_at?: string
          estado?: string
          id?: string
          nota_compra?: string | null
          order_id: string
          presentacion_id?: string | null
          recibido_at?: string | null
          recibido_por?: string | null
          stock_enviado_at?: string | null
          stock_por_ticket?: string | null
          stock_resultado?: string | null
          supply_item_id: string
          unidad: string
        }
        Update: {
          cantidad?: number
          cantidad_comprada?: number | null
          cantidad_recibida?: number | null
          comprado?: boolean
          comprado_at?: string | null
          comprado_por?: string | null
          created_at?: string
          estado?: string
          id?: string
          nota_compra?: string | null
          order_id?: string
          presentacion_id?: string | null
          recibido_at?: string | null
          recibido_por?: string | null
          stock_enviado_at?: string | null
          stock_por_ticket?: string | null
          stock_resultado?: string | null
          supply_item_id?: string
          unidad?: string
        }
        Relationships: [
          {
            foreignKeyName: "supply_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "supply_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supply_order_items_presentacion_id_fkey"
            columns: ["presentacion_id"]
            isOneToOne: false
            referencedRelation: "supply_item_presentations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supply_order_items_stock_por_ticket_fkey"
            columns: ["stock_por_ticket"]
            isOneToOne: false
            referencedRelation: "purchase_tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supply_order_items_supply_item_id_fkey"
            columns: ["supply_item_id"]
            isOneToOne: false
            referencedRelation: "supply_items"
            referencedColumns: ["id"]
          },
        ]
      }
      supply_orders: {
        Row: {
          consolidation_id: string | null
          created_at: string
          employee_id: string
          estado: string
          id: string
          submitted_at: string | null
          sucursal: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          consolidation_id?: string | null
          created_at?: string
          employee_id: string
          estado?: string
          id?: string
          submitted_at?: string | null
          sucursal: string
          updated_at?: string
        }
        Update: {
          consolidation_id?: string | null
          created_at?: string
          employee_id?: string
          estado?: string
          id?: string
          submitted_at?: string | null
          sucursal?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supply_orders_consolidation_id_fkey"
            columns: ["consolidation_id"]
            isOneToOne: false
            referencedRelation: "supply_consolidations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supply_orders_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      supply_receipt_movements: {
        Row: {
          cantidad: number
          created_at: string
          created_by: string | null
          id: string
          ok: boolean
          order_item_id: string
          shopify_result: string | null
          sucursal: string
          supply_item_id: string
        }
        ComputedFields: never
        Insert: {
          cantidad: number
          created_at?: string
          created_by?: string | null
          id?: string
          ok?: boolean
          order_item_id: string
          shopify_result?: string | null
          sucursal: string
          supply_item_id: string
        }
        Update: {
          cantidad?: number
          created_at?: string
          created_by?: string | null
          id?: string
          ok?: boolean
          order_item_id?: string
          shopify_result?: string | null
          sucursal?: string
          supply_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supply_receipt_movements_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "supply_order_items"
            referencedColumns: ["id"]
          },
        ]
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      suspicious_attendance_logs: {
        Row: {
          attempted_type: string
          created_at: string
          distance_meters: number
          employee_id: string
          id: string
          latitude: number
          longitude: number
          max_distance_meters: number
          sucursal_id: string
        }
        ComputedFields: never
        Insert: {
          attempted_type: string
          created_at?: string
          distance_meters: number
          employee_id: string
          id?: string
          latitude: number
          longitude: number
          max_distance_meters: number
          sucursal_id: string
        }
        Update: {
          attempted_type?: string
          created_at?: string
          distance_meters?: number
          employee_id?: string
          id?: string
          latitude?: number
          longitude?: number
          max_distance_meters?: number
          sucursal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "suspicious_attendance_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "suspicious_attendance_logs_sucursal_id_fkey"
            columns: ["sucursal_id"]
            isOneToOne: false
            referencedRelation: "sucursales"
            referencedColumns: ["id"]
          },
        ]
      }
      sync_logs: {
        Row: {
          completed_at: string | null
          created_by: string | null
          details: Json | null
          employees_created: number | null
          employees_updated: number | null
          errors_count: number | null
          id: string
          started_at: string
          status: string
          sync_type: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_by?: string | null
          details?: Json | null
          employees_created?: number | null
          employees_updated?: number | null
          errors_count?: number | null
          id?: string
          started_at?: string
          status?: string
          sync_type?: string
        }
        Update: {
          completed_at?: string | null
          created_by?: string | null
          details?: Json | null
          employees_created?: number | null
          employees_updated?: number | null
          errors_count?: number | null
          id?: string
          started_at?: string
          status?: string
          sync_type?: string
        }
        Relationships: []
      }
      tipos_contratacion: {
        Row: {
          activo: boolean | null
          created_at: string | null
          descripcion: string | null
          id: string
          nombre: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean | null
          created_at?: string | null
          descripcion?: string | null
          id?: string
          nombre: string
        }
        Update: {
          activo?: boolean | null
          created_at?: string | null
          descripcion?: string | null
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string | null
          id: string
          nickname: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          nickname?: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          nickname?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vacations: {
        Row: {
          aprobado_at: string | null
          aprobado_por: string | null
          comentarios: string | null
          created_at: string | null
          dias: number
          employee_id: string
          estado: string
          fecha_fin: string
          fecha_inicio: string
          id: string
          pagadas: boolean | null
          rechazado_motivo: string | null
        }
        ComputedFields: never
        Insert: {
          aprobado_at?: string | null
          aprobado_por?: string | null
          comentarios?: string | null
          created_at?: string | null
          dias: number
          employee_id: string
          estado?: string
          fecha_fin: string
          fecha_inicio: string
          id?: string
          pagadas?: boolean | null
          rechazado_motivo?: string | null
        }
        Update: {
          aprobado_at?: string | null
          aprobado_por?: string | null
          comentarios?: string | null
          created_at?: string | null
          dias?: number
          employee_id?: string
          estado?: string
          fecha_fin?: string
          fecha_inicio?: string
          id?: string
          pagadas?: boolean | null
          rechazado_motivo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vacations_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      ventas_mensuales: {
        Row: {
          created_at: string | null
          created_by: string | null
          id: string
          periodo: string
          updated_at: string | null
          venta_total: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          periodo: string
          updated_at?: string | null
          venta_total: number
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          periodo?: string
          updated_at?: string | null
          venta_total?: number
        }
        Relationships: []
      }
    }
    Views: {
      v_cadbury_costeo_adicionales: {
        Row: {
          actualizado: string | null
          aplica_en: string | null
          estado_receta: string | null
          nombre: string | null
          precio: number | null
          sku: string | null
          sucursal: string | null
          tipo_costeo: string | null
        }
        ComputedFields: never
        Insert: {
          actualizado?: string | null
          aplica_en?: string | null
          estado_receta?: string | null
          nombre?: string | null
          precio?: number | null
          sku?: string | null
          sucursal?: string | null
          tipo_costeo?: string | null
        }
        Update: {
          actualizado?: string | null
          aplica_en?: string | null
          estado_receta?: string | null
          nombre?: string | null
          precio?: number | null
          sku?: string | null
          sucursal?: string | null
          tipo_costeo?: string | null
        }
        Relationships: []
      }
      v_cadbury_costeo_insumos: {
        Row: {
          actualizado: string | null
          costo_con_merma: number | null
          costo_unidad: number | null
          fuente: string | null
          merma_pct: number | null
          nombre: string | null
          sku: string | null
          sucursal: string | null
          unidad: string | null
        }
        ComputedFields: never
        Insert: {
          actualizado?: string | null
          costo_con_merma?: never
          costo_unidad?: number | null
          fuente?: string | null
          merma_pct?: number | null
          nombre?: string | null
          sku?: string | null
          sucursal?: string | null
          unidad?: string | null
        }
        Update: {
          actualizado?: string | null
          costo_con_merma?: never
          costo_unidad?: number | null
          fuente?: string | null
          merma_pct?: number | null
          nombre?: string | null
          sku?: string | null
          sucursal?: string | null
          unidad?: string | null
        }
        Relationships: []
      }
      v_cadbury_costeo_productos: {
        Row: {
          actualizado: string | null
          categoria: string | null
          confiabilidad: string | null
          costo: number | null
          estado_receta: string | null
          margen_bruto: number | null
          nombre: string | null
          pct_costo: number | null
          precio_didi_food: number | null
          precio_mostrador: number | null
          precio_rappi: number | null
          precio_ref: number | null
          precio_ref_sin_iva: number | null
          precio_salon: number | null
          precio_uber_eats: number | null
          precio_weborders: number | null
          sku: string | null
          sucursal: string | null
          tipo_costeo: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_cadbury_costeo_recetas: {
        Row: {
          cantidad: number | null
          costo_unitario_con_merma: number | null
          insumo: string | null
          insumo_sku: string | null
          producto: string | null
          producto_sku: string | null
          subtotal: number | null
          unidad: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      estado_instalacion: { Args: Record<PropertyKey, never>; Returns: Json }
      empresa_publica: {
        Args: Record<PropertyKey, never>
        Returns: {
          color_principal: string | null
          dominio_app: string | null
          logo_claro_path: string | null
          logo_oscuro_path: string | null
          nombre_comercial: string
          sitio_web: string | null
        }[]
      }
      aprobar_ticket_compra: {
        Args: { p_ticket_id: string }
        Returns: undefined
      }
      anular_ticket_compra: {
        Args: { p_motivo: string; p_ticket_id: string }
        Returns: undefined
      }
      can_generate_quotes: { Args: { _user_id: string }; Returns: boolean }
      can_manage_convenio: { Args: { p_id: string }; Returns: boolean }
      can_read_convenio: { Args: { p_id: string }; Returns: boolean }
      can_view_providers: { Args: { _user_id: string }; Returns: boolean }
      complete_convenio_signature: {
        Args: {
          p_agent: string
          p_documento: string
          p_firma: string
          p_id: string
          p_ip: string
          p_nombre: string
          p_user: string
          p_version: number
        }
        Returns: undefined
      }
      convenio_user_by_email: { Args: { p_email: string }; Returns: string }
      create_kudo: {
        Args: {
          p_category: string
          p_message: string
          p_notify_manager?: boolean
          p_to_employee_id: string
        }
        Returns: {
          category: string
          created_at: string
          from_employee_id: string
          hidden: boolean
          hidden_at: string | null
          hidden_by: string | null
          hidden_reason: string | null
          id: string
          message: string
          notify_manager: boolean
          to_employee_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "kudos"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      current_club_customer_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_leader_employee_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_leader_sucursal: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      delete_purchase_ticket_complete: {
        Args: { p_ticket_id: string }
        Returns: string
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      find_duplicate_purchase_ticket: {
        Args: { p_fecha: string; p_numero: string }
        Returns: {
          created_at: string
          fecha_ticket: string
          id: string
          proveedor: string
          total: number
        }[]
      }
      get_branch_team: {
        Args: Record<PropertyKey, never>
        Returns: {
          apellido: string
          asistencia_requerida: boolean
          avatar_url: string
          id: string
          nombre: string
          puesto: string
        }[]
      }
      get_branch_team_dates: {
        Args: Record<PropertyKey, never>
        Returns: {
          cumple_mes_dia: string
          fecha_ingreso: string
          id: string
        }[]
      }
      get_buyer_supply_list: {
        Args: Record<PropertyKey, never>
        Returns: {
          cantidad: number
          cantidad_comprada: number
          cantidad_recibida: number
          comprado: boolean
          comprado_at: string
          consolidation_created_at: string
          consolidation_id: string
          estado: string
          insumo: string
          insumo_orden: number
          line_id: string
          nota_compra: string
          presentacion: string
          presentacion_id: string
          proveedor: string
          recibido_at: string
          solicitante: string
          sucursal: string
          supply_item_id: string
          unidad: string
        }[]
      }
      get_employer_contributions: {
        Args: { p_periodo: string }
        Returns: {
          concepto: string
          employee_id: string
          fecha_pago: string
          institucion: string
          monto: number
          payment_id: string
          periodo_cubierto: string
        }[]
      }
      get_paid_payroll_periods: {
        Args: Record<PropertyKey, never>
        Returns: {
          periodo: string
        }[]
      }
      get_provider_author_names: {
        Args: Record<PropertyKey, never>
        Returns: {
          author_name: string
          provider_id: string
        }[]
      }
      get_reviewer_names: {
        Args: { _ids: string[] }
        Returns: {
          nombre: string
          user_id: string
        }[]
      }
      get_stamp_branches: {
        Args: Record<PropertyKey, never>
        Returns: {
          activo: boolean
          id: string
          nombre: string
          qr_token: string
        }[]
      }
      get_supply_presentation_prices: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          precio: number
        }[]
      }
      get_user_email: { Args: { _user_id: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin_or_hr: { Args: { _user_id: string }; Returns: boolean }
      is_branch_leader_of: {
        Args: { _employee_id: string; _user_id: string }
        Returns: boolean
      }
      is_compras_user: { Args: { _user_id: string }; Returns: boolean }
      is_internal_user: { Args: { _user_id: string }; Returns: boolean }
      is_supply_buyer: { Args: { _user_id: string }; Returns: boolean }
      mark_supply_line: {
        Args: {
          p_cantidad?: number
          p_comprado: boolean
          p_line_id: string
          p_nota?: string
          p_presentacion?: string
        }
        Returns: undefined
      }
      mark_supply_received: {
        Args: { p_cantidad: number; p_line_id: string }
        Returns: undefined
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      normalize_ticket_number: { Args: { p: string }; Returns: string }
      public_feedback_branches: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          nombre: string
        }[]
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      renew_convenios: { Args: Record<PropertyKey, never>; Returns: undefined }
      set_kudo_hidden: {
        Args: { p_hidden: boolean; p_kudo_id: string; p_reason?: string }
        Returns: {
          category: string
          created_at: string
          from_employee_id: string
          hidden: boolean
          hidden_at: string | null
          hidden_by: string | null
          hidden_reason: string | null
          id: string
          message: string
          notify_manager: boolean
          to_employee_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "kudos"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      sync_convenio_member: { Args: { p_user: string }; Returns: undefined }
    }
    Enums: {
      app_role: "admin" | "hr" | "employee" | "compras"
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
      app_role: ["admin", "hr", "employee", "compras"],
    },
  },
} as const
