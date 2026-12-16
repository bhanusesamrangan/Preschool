import path from 'path';
import {fileURLToPath} from 'url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({path: path.resolve(__dirname, '../../../.env')});

export const env = {
  port: Number(process.env.BACKEND_PORT || 4000),
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://sanskar:sanskar_secret@localhost:5432/sanskar_erp',
  allowTempRoleSwitch: process.env.ALLOW_TEMP_ROLE_SWITCH !== 'false',
  storageDir: process.env.STORAGE_DIR || path.resolve(__dirname, '../../../storage'),
};
