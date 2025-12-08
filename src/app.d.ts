// src/app.d.ts
import type { User } from '@supabase/supabase-js';

declare global {
  namespace App {
    interface Locals {
      user: User | null;
    }
    interface PageData {
      user: User | null;
    }
  }
}

export {};