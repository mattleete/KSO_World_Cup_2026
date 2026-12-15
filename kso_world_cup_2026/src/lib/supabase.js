import { createClient } from '@supabase/supabase-js'
import { DEMO_MODE } from '../config'
import { createDemoClient } from '../demo/demoClient'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// In demo mode every call goes to an in-memory copy of the data instead.
export const supabase = DEMO_MODE
  ? createDemoClient()
  : createClient(supabaseUrl, supabaseAnonKey)
