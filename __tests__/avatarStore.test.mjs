/**
 * Testes — foto de perfil compartilhada (Perfil → Home), por conta.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  criarAvatarStore, chaveAvatar, nomeArquivoAvatar, copiarParaDocumentos,
} from '../src/utils/avatarStore.js';

function storageFalso(inicial = {}) {
  const dados = { ...inicial };
  return {
    dados,
    async getItem(k) { return k in dados ? dados[k] : null; },
    async setItem(k, v) { dados[k] = v; },
    async removeItem(k) { delete dados[k]; },
  };
}

function fsFalso() {
  const arquivos = new Set();
  const Paths = { document: { uri: 'file:///docs/' } };
  class File {
    constructor(a, b) { this.uri = b ? `${a.uri}${b}` : a; }
    get exists() { return arquivos.has(this.uri); }
    delete() { arquivos.delete(this.uri); }
    copy(dest) { arquivos.add(dest.uri); }
  }
  return { arquivos, File, Paths };
}

test('chave e nome do arquivo por conta', () => {
  assert.equal(chaveAvatar('u1'), 'avatar_uri_u1');
  assert.equal(chaveAvatar(null), null);
  assert.equal(nomeArquivoAvatar('abc-123'), 'avatar_abc-123.jpg');
  assert.equal(nomeArquivoAvatar('../x'), 'avatar_x.jpg');
  assert.equal(nomeArquivoAvatar(''), null);
});

test('web: mantém o URI escolhido (sem cópia)', () => {
  const fs = fsFalso();
  assert.equal(copiarParaDocumentos('blob:abc', 'u1', { platform: 'web', ...fs }), 'blob:abc');
  assert.equal(fs.arquivos.size, 0);
});

test('app instalado: copia para documentos e sobrescreve', () => {
  const fs = fsFalso();
  fs.arquivos.add('file:///docs/avatar_u1.jpg');
  const uri = copiarParaDocumentos('file:///cache/ImagePicker/x.jpg', 'u1', { platform: 'android', ...fs });
  assert.equal(uri, 'file:///docs/avatar_u1.jpg');
  assert.ok(fs.arquivos.has(uri));
});

test('falha na cópia: volta ao URI original', () => {
  class File { constructor() { throw new Error('x'); } }
  assert.equal(copiarParaDocumentos('file:///c.jpg', 'u1', { platform: 'ios', File, Paths: { document: {} } }), 'file:///c.jpg');
});

test('carregar lê a foto da conta e avisa os assinantes', async () => {
  const storage = storageFalso({ avatar_uri_u1: 'file:///docs/avatar_u1.jpg' });
  const store = criarAvatarStore({ storage, platform: 'web' });
  const vistos = [];
  store.assinar((e) => vistos.push(e.uri));
  assert.equal(store.get('u1'), null);
  await store.carregar('u1');
  assert.equal(store.get('u1'), 'file:///docs/avatar_u1.jpg');
  assert.deepEqual(vistos, ['file:///docs/avatar_u1.jpg']);
});

test('definir no Perfil aparece na Home (mesmo store) e persiste', async () => {
  const storage = storageFalso();
  const fs = fsFalso();
  const store = criarAvatarStore({ storage, platform: 'ios', ...fs });
  let naHome = null;
  store.assinar(() => { naHome = store.get('u1'); });
  await store.definir('u1', 'file:///cache/pick.jpg');
  assert.equal(naHome, 'file:///docs/avatar_u1.jpg');
  assert.equal(storage.dados.avatar_uri_u1, 'file:///docs/avatar_u1.jpg');
});

test('remover apaga chave e arquivo', async () => {
  const storage = storageFalso();
  const fs = fsFalso();
  const store = criarAvatarStore({ storage, platform: 'android', ...fs });
  await store.definir('u1', 'file:///cache/pick.jpg');
  await store.remover('u1');
  assert.equal(store.get('u1'), null);
  assert.equal(storage.dados.avatar_uri_u1, undefined);
  assert.equal(fs.arquivos.size, 0);
});

test('outra conta não vê a foto; limpar esquece a da sessão', async () => {
  const storage = storageFalso({ avatar_uri_u1: 'a.jpg' });
  const store = criarAvatarStore({ storage, platform: 'web' });
  await store.carregar('u1');
  assert.equal(store.get('u2'), null);
  store.limpar();
  assert.equal(store.get('u1'), null);
  // Recarrega da chave da conta ao voltar.
  await store.carregar('u1');
  assert.equal(store.get('u1'), 'a.jpg');
});

test('troca de conta durante a leitura não grava a foto da conta anterior', async () => {
  let soltar;
  const storage = {
    getItem: (k) => (k === 'avatar_uri_u1' ? new Promise((r) => { soltar = () => r('u1.jpg'); }) : Promise.resolve('u2.jpg')),
  };
  const store = criarAvatarStore({ storage, platform: 'web' });
  const p1 = store.carregar('u1');
  await store.carregar('u2');
  soltar();
  await p1;
  assert.equal(store.get('u2'), 'u2.jpg');
  assert.equal(store.get('u1'), null);
});
