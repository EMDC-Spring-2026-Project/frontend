// Run from the frontend folder with node scripts/check-group-retries.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { create } = require('zustand');

const requests = [];
const api = {
  post(url, body, options) {
    assert.equal(options.timeout, 20000);
    return new Promise((resolve, reject) => requests.push({
      url, body: JSON.parse(JSON.stringify(body)), resolve, reject,
    }));
  },
};
const source = fs.readFileSync('src/store/primary_stores/scoreSheetStore.ts', 'utf8');
const output = {};
vm.runInNewContext(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, {
  exports: output,
  require(name) {
    if (name === 'zustand') return { create };
    if (name === 'zustand/middleware') return {
      persist: initializer => initializer, createJSONStorage: () => undefined,
    };
    if (name === 'react-hot-toast') return { default: { success() {}, error() {} } };
    if (name.endsWith('/api')) return { api };
    return {};
  },
});

const store = output.useScoreSheetStore;
const { submitMultipleScoreSheets: submit, updateMultipleScores: save } = store.getState();
const first = () => store.getState().multipleScoreSheets[0];
function load(sheets) {
  store.setState({ bulkLoad: { state: 'ready', key: 'test' }, multipleScoreSheets: sheets });
}
function take(...ids) {
  const batch = requests.splice(0);
  assert.deepEqual(batch.map(r => r.body.id), ids);
  return batch;
}

(async () => {
  for (const [before, after] of [
    [{ field1: 3 }, { field1: 0 }],
    [{ field1: 0 }, { field1: -5 }],
    [{ field9: 'Old comment' }, { field9: '' }],
  ]) {
    const original = [{ id: 1, ...before }, { id: 2, field1: 2 }];
    const edited = [{ id: 1, ...after }, original[1]];
    load(original);
    const initial = submit(original);
    const [a, b] = take(1, 2);
    a.resolve();
    b.reject(new Error('offline'));
    await assert.rejects(initial);
    assert.equal(first().isSubmitted, true);

    const unchanged = submit(original);
    take(2)[0].reject(new Error('offline'));
    await assert.rejects(unchanged);

    const changed = submit(edited);
    const [edit, retry] = take(1, 2);
    assert.deepEqual(edit.body, { ...edited[0], isSubmitted: true });
    edit.reject(new Error('offline'));
    retry.resolve();
    await assert.rejects(changed);
    assert.deepEqual({ ...first() }, { ...original[0], isSubmitted: true });

    const last = submit(edited);
    take(1)[0].resolve();
    await last;
    await submit(edited);
    take();
  }

  const group = [{ id: 1, field9: 'Note', isSubmitted: true }];
  const clear = [{ id: 1, field9: '' }];
  load(group);
  const saving = save(clear);
  await assert.rejects(submit(clear), /in progress/);
  take(1)[0].reject(new Error('offline'));
  await assert.rejects(saving);
  const retry = submit(clear);
  const [request] = take(1);
  assert.equal(request.body.field9, '');
  load(group);
  request.resolve();
  await assert.rejects(retry, /group changed/);
  assert.equal(first().field9, 'Note');
  console.log('Group retry checks passed for scores, penalties and cleared comments.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
