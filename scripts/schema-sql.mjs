// Writes docs/supabase.sql from the schema the server itself uses.
import fs from 'node:fs';
import { schemaSql } from '../server/src/db.js';

fs.writeFileSync(new URL('../docs/supabase.sql', import.meta.url), schemaSql());
