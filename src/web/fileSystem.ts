/** Browser stand-in for expo-file-system: the website keeps no files, so there is never one to find. */
export class File {
  exists = false;
  uri = '';
  name = '';
  size = 0;
  textSync() { return ''; }
  async write() {}
  delete() {}
}
export class Directory {
  uri = '';
  create() {}
  list(): File[] { return []; }
}
export const Paths = { document: new Directory(), cache: new Directory() };
