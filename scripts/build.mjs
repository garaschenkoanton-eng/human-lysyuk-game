import { cp, rm } from 'node:fs/promises';
const dist = new URL('../dist/', import.meta.url);
await rm(dist,{recursive:true,force:true});
await cp(new URL('../src/',import.meta.url),dist,{recursive:true});

