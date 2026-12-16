import { openDatabase, seed, DB_PATH } from './database';

const db = openDatabase();
seed(db);
console.log(`[welly] Base de dados reposta com dados de demonstração: ${DB_PATH}`);
