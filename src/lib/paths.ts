/** Where things live on the data branch. */
export const ACCOUNTS = 'accounts.enc.json';
/** The one file that used to hold everything. */
export const SINGLE_FILE = 'lifts.enc.json';

export const userFolder = (id: string) => `users/${id}/`;
/** Unit, exercises and which years have logs. */
export const profilePath = (id: string) => `${userFolder(id)}profile.enc.json`;
export const yearPath = (id: string, year: string) => `${userFolder(id)}${year}.enc.json`;
