import { Marked } from './vendor/marked.js';
import { messageRenderer } from './markdown.js';
import { t, formatNumber } from './i18n.js';
import { repeatCode, sampleMatches } from './local-example.js';
import { confirmAction } from './components.js';
import { canDefaultModel, localWorkspace } from './local-workspace.js';
import {
  sample,
  sampleCases,
  sampleLine,
  comparisonChecks,
  passingComparison,
  roles,
  readSnapshot,
  uploadFiles,
  definitionFor,
  submitTask,
  readReport,
  reportCode,
} from './local-task.js';

const tr = (key, values) => t(`ui.start_${key}`, values);
const ready = (c) => c.enabled && c.status === 'ready';
const active = new Set();
const renderMarkdown = messageRenderer(Marked);
let inMemoryDraft;
export function rememberLocalDraft(target) {
  inMemoryDraft = target.querySelector('.local-start')?.snapshot?.();
}
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
function tag(type, txt, cls) {
  const node = document.createElement(type);
  if (txt !== undefined) node.textContent = txt;
  if (cls) node.className = cls;
  return node;
}
function group(cls, ...nodes) {
  const div = tag('div', undefined, cls);
  div.append(...nodes);
  return div;
}
const hint = (text) => tag('p', text, 'local-hint');
function action(text, fn, cls = 'secondary') {
  const node = tag('button', text, cls);
  node.type = 'button';
  node.addEventListener('click', fn);
  return node;
}
function link(name, href) {
  const a = tag('a', tr(name));
  a.href = href;
  return a;
}
function field(key, control) {
  control.id = 'local-' + key;
  const label = tag('label', tr(key));
  label.htmlFor = control.id;
  if (control.localName === 'hx-select') control.setAttribute('aria-label', tr(key));
  return group('local-field', label, control);
}
function check(key) {
  const input = tag('input');
  input.type = 'checkbox';
  input.id = 'local-' + key;
  const label = tag('label', undefined, 'local-check'),
    text = tag('span', tr(key));
  label.append(input, text);
  return { input, label, text };
}
function input(type) {
  const node = tag('input');
  node.type = type;
  node.autocomplete = 'off';
  node.spellcheck = false;
  return node;
}
function alertBox() {
  const node = hint('');
  node.setAttribute('role', 'alert');
  return node;
}
function status(text) {
  const node = hint(text);
  node.setAttribute('role', 'status');
  return node;
}
function isLocal(config) {
  return /^http:\/\/127\.0\.0\.1:(11434|1234)\/v1$/.test(config?.base_url);
}
function savedJobs(key) {
  const jobs = JSON.parse(localStorage.getItem(key) || '[]');
  if (
    !Array.isArray(jobs) ||
    jobs.length > 2 ||
    !jobs.every(
      (j) =>
        j &&
        uuid.test(j.key) &&
        Object.hasOwn(roles, j.role) &&
        (!j.session || uuid.test(j.session)) &&
        (!j.run || uuid.test(j.run)) &&
        (!j.run || j.session),
    )
  )
    return [];
  return jobs;
}

async function connect(api, connections, params) {
  const matches = connections.filter(
    (c) =>
      c.kind === params.kind &&
      c.provider === params.provider &&
      (params.kind === 'sandbox' ||
        (c.config.base_url === params.config.base_url && c.config.model === params.config.model)),
  );
  const existing = matches.find(ready);
  if (existing && !params.credential) return existing.id;
  if (matches.length) throw Error('inactive');
  const created = await api('POST', '/connections', params);
  connections.push(created);
  const verified = await api('POST', '/connections/' + created.id + '/validate');
  if (verified.status !== 'ready') throw Error(params.kind === 'sandbox' ? 'bad_local' : 'bad_model');
  const result = verified.enabled ? verified : await api('PATCH', '/connections/' + created.id, { enabled: true });
  Object.assign(created, result);
  return result.id;
}

export function renderLocalStart(target, connections, api) {
  const key = 'hexagon.local.tasks.v1:' + localWorkspace();
  const draft = inMemoryDraft?.key === key ? inMemoryDraft : target.querySelector('.local-start')?.snapshot?.();
  inMemoryDraft = undefined;
  const root = tag('section', undefined, 'local-start');
  target.replaceChildren(root);
  const list = link('list', '#sessions?all=1');
  let jobs;
  try {
    jobs = savedJobs(key);
  } catch {
    root.append(alertBox(), list);
    root.firstChild.textContent = tr('storage');
    return;
  }
  const save = () => localStorage.setItem(key, JSON.stringify(jobs));
  if (jobs.length) {
    observe(root, jobs, api, key, list);
    return;
  }
  const sampleTab = action(tr('sample'), () => switchTab(false)),
    filesTab = action(tr('files'), () => switchTab(true));
  const tabs = group('local-tabs', sampleTab, filesTab);
  const context = tag('textarea');
  context.rows = 3;
  context.maxLength = 1600;
  const error = alertBox(),
    fileError = alertBox(),
    fileList = group('local-files'),
    code = tag('pre', sample.source);
  const filename = input('text'),
    source = tag('textarea');
  filename.placeholder = 'example.js';
  source.rows = 4;
  source.spellcheck = false;
  const pick = action(tr('add'), () => addFiles([new File([source.value], filename.value.trim())], true));
  const own = group(
    'local-stack local-import',
    hint(tr('dropzone')),
    hint(tr('pick')),
    field('filename', filename),
    field('source', source),
    pick,
    fileError,
    fileList,
    hint(tr('snapshot')),
  );
  const demo = group('local-stack', tag('strong', sample.name), code, hint(tr('sample_tip')));
  const access = check('access'),
    two = check('two');
  const go = action(
    tr('submit'),
    () => {
      if (!navigator.locks) {
        void start();
        return;
      }
      void navigator.locks.request(key, { ifAvailable: true }, (lock) => {
        if (lock) return start();
        error.textContent = tr('already_running');
      });
    },
    'primary',
  );
  let custom = false,
    files = [],
    busy = false,
    reading = false;
  const notes = [tr('brief'), tr('own_brief')];
  function switchTab(toFiles) {
    if (busy || reading) return;
    if (context.value) notes[Number(custom)] = context.value;
    custom = toFiles;
    own.hidden = !custom;
    demo.hidden = custom;
    filesTab.setAttribute('aria-pressed', String(custom));
    sampleTab.setAttribute('aria-pressed', String(!custom));
    context.value = notes[Number(custom)];
    access.input.checked = false;
    update();
  }
  function paintFiles() {
    fileList.replaceChildren();
    if (files.length) fileList.append(tag('strong', tr('safe_selected')));
    for (const f of files) {
      const preview = tag('details');
      preview.append(tag('summary', f.name), tag('pre', f.source));
      const remove = action(tr('drop', { name: f.name }), () => {
        files = files.filter((item) => item !== f);
        paintFiles();
        filename.focus();
      });
      fileList.append(preview, remove);
    }
    access.input.checked = false;
    update();
  }
  async function addFiles(items, fromEditor) {
    if (busy || reading) return;
    reading = true;
    fileError.textContent = '';
    access.input.checked = false;
    update();
    try {
      const previous = files.map((f) => new File([f.source], f.name));
      files = await readSnapshot([...previous, ...items]);
      if (fromEditor) {
        filename.value = '';
        source.value = '';
        filename.focus();
      }
    } catch (e) {
      fileError.textContent = tr(e.message.startsWith('file_') ? e.message : 'file_text');
      if (e.message === 'file_secret') source.value = '';
    } finally {
      reading = false;
      paintFiles();
    }
  }
  own.addEventListener('dragover', (e) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    own.classList.add('is-over');
  });
  own.addEventListener('dragleave', () => own.classList.remove('is-over'));
  own.addEventListener('drop', (e) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    own.classList.remove('is-over');
    void addFiles([...e.dataTransfer.files], false);
  });
  own.addEventListener('input', () => {
    access.input.checked = false;
    update();
  });
  const left = group(
    'local-stack local-pane',
    tabs,
    demo,
    own,
    field('context', context),
    two.label,
    hint(tr('two_hint')),
  );
  const model = tag('hx-select'),
    protocol = tag('hx-select');
  protocol.setOptions([
    { value: 'openai-compatible', label: 'OpenAI Chat Completions' },
    { value: 'anthropic-compatible', label: 'Anthropic Messages' },
  ]);
  protocol.value = 'openai-compatible';
  const endpoint = input('text'),
    modelId = input('text'),
    secret = input('password');
  secret.autocomplete = 'new-password';
  endpoint.placeholder = 'https://api.openai.com/v1';
  protocol.addEventListener('change', () => {
    endpoint.placeholder =
      protocol.value === 'openai-compatible' ? 'https://api.openai.com/v1' : 'https://api.anthropic.com';
  });
  const manual = group(
    'local-stack',
    field('protocol', protocol),
    field('endpoint', endpoint),
    field('model_id', modelId),
    field('key', secret),
    hint(tr('saved')),
  );
  const saved = connections
    .filter(
      (c) => c.kind === 'model' && ['anthropic-compatible', 'openai-compatible'].includes(c.provider) && ready(c),
    )
    .map((c) => ({
      value: c.id,
      label: isLocal(c.config)
        ? tr('on_device', { model: c.config.model, port: new URL(c.config.base_url).port })
        : tr('existing', { name: c.name, model: c.config.model }),
      config: c.config,
      id: c.id,
    }));
  function modelOptions(models) {
    const found = models
      .filter((m) => !saved.some((s) => s.config.base_url === m.base_url && s.config.model === m.model))
      .map((config) => ({
        value: config.base_url + '#' + config.model,
        config,
        label: tr('on_device', { model: config.model, port: new URL(config.base_url).port }),
      }));
    return [...saved, ...found];
  }
  let options = modelOptions(draft?.discovered || []),
    detecting = false;
  const detect = action(tr('detect'), discover, 'local-plain');
  const more = tag('details', undefined, 'local-connections');
  const result = status(''),
    inference = hint(tr('inference')),
    pending = hint('');
  more.append(tag('summary', tr('more_models')), group('local-row', detect), result);
  function populate(selected) {
    model.setOptions([
      ...options.filter((entry) => canDefaultModel(entry.config)).map(({ value, label }) => ({ value, label })),
      { value: 'manual', label: tr('manual') },
      ...options.filter((entry) => !canDefaultModel(entry.config)).map(({ value, label }) => ({ value, label })),
    ]);
    model.value =
      options.some((o) => o.value === selected) || selected === 'manual'
        ? selected
        : saved.find((entry) => canDefaultModel(entry.config))?.value || 'manual';
    manual.hidden = model.value !== 'manual';
    access.input.checked = false;
    update();
  }
  async function discover() {
    if (detecting || busy) return;
    detecting = true;
    detect.disabled = true;
    result.textContent = tr('detecting');
    try {
      const { models } = await api('POST', '/local/models');
      if (!root.isConnected || busy) return;
      const prior = model.value;
      options = modelOptions(models);
      populate(prior);
      result.textContent = tr(models.length ? 'detected' : 'not_found', { count: formatNumber(models.length) });
    } catch {
      result.textContent = tr('discover_error');
    } finally {
      detecting = false;
      detect.disabled = false;
      update();
    }
  }
  function update() {
    const choice = options.find((c) => c.value === model.value);
    inference.hidden = !isLocal(choice?.config);
    access.text.textContent = tr(isLocal(choice?.config) ? 'local_access' : 'access');
    go.textContent = tr(busy ? 'connect' : two.input.checked ? 'both' : 'submit');
    pick.disabled = reading || busy || !filename.value.trim() || !source.value.trim();
    pending.textContent = custom
      ? source.value || filename.value
        ? tr('pending')
        : !files.length
          ? tr('files_empty')
          : ''
      : '';
    go.disabled =
      busy ||
      reading ||
      detecting ||
      !access.input.checked ||
      !context.value.trim() ||
      (custom && (!files.length || !!source.value || !!filename.value)) ||
      (!choice && (!secret.value.trim() || !modelId.value.trim() || !endpoint.value.trim()));
  }
  model.addEventListener('change', () => {
    manual.hidden = model.value !== 'manual';
    access.input.checked = false;
    update();
  });
  manual.addEventListener('input', () => {
    access.input.checked = false;
    update();
  });
  manual.addEventListener('change', () => {
    access.input.checked = false;
    update();
  });
  context.addEventListener('input', () => {
    access.input.checked = false;
    update();
  });
  two.input.addEventListener('change', () => {
    access.input.checked = false;
    update();
  });
  access.input.addEventListener('change', update);
  const logo = tag('img');
  logo.src = '/console/brands/boxlite.svg';
  logo.alt = '';
  logo.width = 20;
  logo.height = 20;
  const right = group(
    'local-stack local-pane',
    group('local-row', logo, tag('strong', 'BoxLite'), tag('span', 'Pi 1.5.2')),
    hint(tr('local_summary')),
    field('model', model),
    group('local-row', link('manage', '#models')),
    manual,
    more,
    inference,
    pending,
    access.label,
    error,
    go,
  );
  const panes = group('local-panes', left, right);
  root.append(
    group('local-heading', tag('h2', tr('heading')), list),
    hint(tr('intro')),
    panes,
    link('guide', '#sandboxes'),
  );
  root.snapshot = () =>
    busy
      ? undefined
      : {
          key,
          custom,
          files,
          notes,
          changed: context.value !== tr(custom ? 'own_brief' : 'brief') ? context.value : undefined,
          filename: filename.value,
          source: source.value,
          two: two.input.checked,
          endpoint: endpoint.value,
          protocol: protocol.value,
          model: model.value,
          modelId: modelId.value,
          discovered: options.filter((o) => !o.id).map((o) => o.config),
        };
  if (draft) {
    files = draft.files;
    filename.value = draft.filename;
    source.value = draft.source;
    two.input.checked = draft.two;
    protocol.value = draft.protocol;
    endpoint.value = draft.endpoint;
    modelId.value = draft.modelId;
    if (draft.changed !== undefined) notes[Number(draft.custom)] = draft.changed;
    paintFiles();
  }
  populate(draft?.model);
  switchTab(draft?.custom || false);

  async function start() {
    if (busy || go.disabled) return;
    const selected = options.find((c) => c.value === model.value);
    const config = selected?.config || { base_url: endpoint.value.trim(), model: modelId.value.trim() };
    if (!selected) {
      try {
        const url = new URL(config.base_url);
        if (
          url.protocol !== 'https:' ||
          url.username ||
          url.password ||
          url.search ||
          url.hash ||
          /\/(?:chat\/completions|messages)\/?$/.test(url.pathname) ||
          !secret.value.trim()
        )
          throw Error();
      } catch {
        error.textContent = tr('setup_error') + ' ' + tr('manual_help');
        endpoint.focus();
        return;
      }
    }
    const inputs = custom ? files : [sample],
      brief = context.value.trim();
    const batch = (two.input.checked ? ['review', 'tests'] : ['review']).map((role) => ({
      role,
      key: crypto.randomUUID(),
      phase: 'planned',
    }));
    busy = true;
    error.textContent = '';
    panes.inert = true;
    update();
    let stage = 'storage';
    try {
      if (savedJobs(key).length) {
        renderLocalStart(target, connections, api);
        return;
      }
      save();
      stage = 'bad_local';
      const sandbox = await connect(api, connections, {
        kind: 'sandbox',
        provider: 'boxlite',
        config: {},
        name: 'BoxLite',
      });
      stage = 'bad_model';
      const id =
        selected?.id ||
        (await connect(api, connections, {
          kind: 'model',
          provider: selected ? 'openai-compatible' : protocol.value,
          name: config.model,
          config,
          ...(selected ? {} : { credential: secret.value.trim() }),
        }));
      secret.value = '';
      stage = 'launch_error';
      const definition = definitionFor(sandbox, id, tr('review'));
      await api('POST', '/sessions/preflight', definition);
      if (!root.isConnected) return;
      if (savedJobs(key).length) {
        renderLocalStart(target, connections, api);
        return;
      }
      jobs = batch;
      save();
      active.add(key);
      if (!location.hash.includes('local=')) history.replaceState(null, '', '#sessions?local=1');
      target.scrollTop = 0;
      observe(root, jobs, api, key, list);
      try {
        await Promise.allSettled(
          jobs.map((job) =>
            submitTask({
              api,
              job,
              save,
              files: uploadFiles(inputs),
              definition: { ...definition, name: tr(job.role) },
              prompt: [
                tr(job.role + '_prompt'),
                tr('files_line', { files: inputs.map((f) => f.name).join(', ') }),
                brief,
                ...(!custom && job.role === 'review'
                  ? [
                      tr('facts', { line: sampleLine }),
                      JSON.stringify(sampleCases),
                      tr('candidate'),
                      JSON.stringify(comparisonChecks),
                    ]
                  : []),
              ].join('\n'),
            }),
          ),
        );
      } finally {
        active.delete(key);
        files = [];
      }
    } catch (e) {
      secret.value = '';
      access.input.checked = false;
      error.textContent = tr(e.message === 'inactive' ? 'inactive' : stage);
      if (stage === 'bad_local') error.append(' ', link('manage_sandbox', '#sandboxes'));
      if (stage === 'bad_model') error.append(' ', link('manage', '#models'));
    } finally {
      busy = false;
      panes.inert = false;
      update();
    }
  }
}

function articleSummary(body, answer) {
  const article = body.querySelector('.local-report');
  const summary = tag('p', answer.textContent);
  article.before(summary);
  answer.textContent = '';
}
function sampleTable() {
  const table = tag('table', undefined, 'local-measurements');
  table.createCaption().textContent = tr('table');
  const row = table.createTHead().insertRow();
  for (const name of ['subtotal', 'expected', 'actual', 'result']) {
    const header = tag('th', tr(name));
    header.scope = 'col';
    row.append(header);
  }
  const body = table.createTBody();
  for (const { subtotal, expected, actual } of sampleCases) {
    const line = body.insertRow();
    if (expected !== actual) line.className = 'local-difference';
    for (const n of [subtotal, expected, actual]) line.insertCell().textContent = formatNumber(n);
    line.insertCell().textContent = tr(expected === actual ? 'pass' : 'fail');
  }
  return table;
}
function downloads(api, job, result, session) {
  const { text, report, bytes } = result;
  const article = tag('article', undefined, 'markdown-body local-report');
  article.tabIndex = 0;
  article.setAttribute('aria-label', report.name);
  try {
    article.innerHTML = renderMarkdown(text);
  } catch {
    article.textContent = text;
  }
  const download = action(
    tr('download', { name: report.name }),
    () => {
      const a = tag('a');
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
      a.href = url;
      a.download = roles[job.role];
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    },
    'primary',
  );
  const sdk = tag('details');
  sdk.append(tag('summary', tr('code')), hint(tr('sdk_note')));
  function snippets(container, make) {
    for (const language of ['python', 'typescript']) {
      const source = make(language);
      const feedback = status('');
      const copy = action(tr('copy', { language: language === 'python' ? 'Python' : 'TypeScript' }), async () => {
        try {
          await navigator.clipboard.writeText(source);
          feedback.textContent = tr('copied');
        } catch {
          feedback.textContent = tr('copy_failed');
        }
      });
      container.append(group('local-row', copy, feedback), tag('pre', source));
    }
  }
  snippets(sdk, (language) => reportCode(language, localWorkspace(), job, report));
  const repeat = tag('details');
  repeat.append(tag('summary', tr('repeat')), hint(tr('repeat_note')));
  repeat.addEventListener('toggle', async () => {
    if (!repeat.open || repeat.dataset.loaded) return;
    repeat.dataset.loaded = 'true';
    try {
      const { files } = await api('GET', '/sessions/' + job.session + '/files');
      const programs = await repeatCode(localWorkspace(), job, session, files);
      if (!programs.demo)
        repeat.append(hint(tr('repeat_files')), tag('pre', files.map((file) => file.path).join('\n')));
      snippets(repeat, (lang) => programs[lang]);
    } catch {
      repeat.append(hint(tr('repeat_error')));
    }
  });
  return group(
    'local-stack local-result',
    tag('strong', tr('model_result')),
    article,
    hint(tr('opinion')),
    download,
    sdk,
    repeat,
  );
}

function observe(root, jobs, api, key, list) {
  const taskGrid = group('local-panes');
  const open = new Set();
  const again = action(tr('again'), async () => {
    if (active.has(key)) return;
    if (open.size && !(await confirmAction(() => tr('keep')))) return;
    if (savedJobs(key)[0]?.key === jobs[0].key) localStorage.removeItem(key);
    location.reload();
  });
  again.hidden = true;
  const description = hint(tr('observe'));
  root.replaceChildren(group('local-heading', tag('h2', tr('progress')), list), description, taskGrid, again);
  root.tabIndex = -1;
  root.focus({ preventScroll: true });
  const finished = new Set();
  function finish(index) {
    finished.add(index);
    again.hidden = finished.size !== jobs.length;
    if (!again.hidden) description.textContent = '';
  }
  jobs.forEach((initial, index) => {
    const info = status(tr('preparing')),
      events = hint(''),
      answer = tag('p'),
      body = group('local-stack'),
      controls = group('local-row');
    const trail = group('local-steps');
    const milestones = new Map([
      ['run.queued', 'run_started'],
      ['workspace.inputs_verified', 'verified_files'],
      ['harness.running', 'agent_started'],
      ['artifact.created', 'report_saved'],
    ]);
    const pane = group(
      'local-stack local-pane',
      tag('h3', tr(initial.role)),
      info,
      trail,
      events,
      answer,
      body,
      controls,
    );
    taskGrid.append(pane);
    let checked = false,
      closing = false,
      closeUnknown = false,
      sessionLink,
      release,
      job = initial,
      after = 0,
      count = 0;
    const schedule = (ms = 1400) => {
      if (root.isConnected) setTimeout(sync, ms);
    };
    const recover = action(tr('try_again'), () => {
      recover.remove();
      checked = false;
      sync();
    });
    const checkClose = status('');
    pane.append(checkClose);
    async function sync() {
      if (!root.isConnected) return;
      try {
        const stored = savedJobs(key)[index];
        if (stored?.key === initial.key) job = stored;
        if (!job.run && active.has(key)) {
          schedule(400);
          return;
        }
        if (!job.session) {
          info.textContent = tr('unknown');
          finish(index);
          return;
        }
        if (!sessionLink) {
          sessionLink = link('detail', '#sessions?id=' + job.session);
          controls.append(sessionLink);
        }
        const session = await api('GET', '/sessions/' + job.session);
        if (session.id !== job.session) throw Error('wrong_session');
        if (session.state === 'closed') open.delete(index);
        else open.add(index);
        if (!job.run && job.phase === 'submitting') {
          const { runs } = await api('GET', '/sessions/' + job.session + '/runs');
          const matches = runs.filter((r) => r.origin?.request_id === job.key && r.session_id === job.session);
          if (matches.length === 1) {
            job.run = matches[0].id;
            job.phase = 'observing';
            const latest = savedJobs(key);
            if (latest[index]?.key === job.key) {
              latest[index] = job;
              localStorage.setItem(key, JSON.stringify(latest));
            }
          }
        }
        if (!job.run) {
          info.textContent = tr(job.phase === 'submitting' ? 'unconfirmed' : 'interrupted');
          controls.append(recover);
          if (job.phase === 'submitting') {
            finish(index);
            return;
          }
        } else if (!checked) {
          const run = await api('GET', '/runs/' + job.run);
          if (run.session_id !== job.session || run.id !== job.run) throw Error('wrong_run');
          let page;
          do {
            page = await api('GET', '/runs/' + job.run + '/events?after=' + after);
            for (const event of page.events) {
              const seq = Number(event.id);
              if (seq > after) {
                after = seq;
                count++;
                if (milestones.has(event.type)) {
                  trail.append(tag('span', tr(milestones.get(event.type))));
                  milestones.delete(event.type);
                }
              }
            }
          } while (page.events.length === 500 && run.state === 'completed');
          events.textContent = tr('events', { count: formatNumber(count) });
          if (run.state === 'completed') {
            info.textContent = tr('verify');
            answer.textContent = run.output?.text || '';
            try {
              const value = await readReport(api, job);
              if (!answer.textContent.trim()) throw Error('missing_report');
              body.replaceChildren(downloads(api, job, value, session));
              const input = await api('GET', '/sessions/' + job.session + '/files').catch(() => null);
              if (input && (await sampleMatches(input.files))) {
                body.prepend(sampleTable());
                if (job.role === 'review' && passingComparison) {
                  const change = group(
                    'local-stack',
                    tag('strong', tr('replacement', { line: sampleLine, count: sampleCases.length })),
                    tag('pre', passingComparison),
                    hint(tr('check_advice')),
                  );
                  body.firstChild.after(change);
                  // Keep interpretation next to the agent report and independent of the test output.
                  articleSummary(body, answer);
                }
              }
              info.textContent = tr('done');
            } catch (e) {
              if (!['missing_report', 'report_changed'].includes(e.message) && e.name !== 'TypeError') throw e;
              info.textContent = tr('missing');
              controls.append(recover);
            }
          } else if (['failed', 'cancelled', 'canceled', 'expired'].includes(run.state)) {
            info.textContent = tr('task_failure');
          } else {
            info.textContent = tr(
              run.state === 'provisioning'
                ? 'starting'
                : ['queued', 'pending'].includes(run.state)
                  ? 'preparing'
                  : run.state === 'running'
                    ? 'running'
                    : 'waiting',
            );
            schedule();
            return;
          }
          checked = true;
        }
        if (session.state === 'closed') {
          release?.remove();
          checkClose.textContent = tr('closed');
          finish(index);
          return;
        }
        if (session.state === 'closing' || closing) {
          checkClose.textContent = tr('closing');
          schedule(2000);
          return;
        }
        if (closeUnknown) {
          checkClose.textContent = tr('closing_failed');
          if (release) release.hidden = true;
          controls.append(recover);
          finish(index);
          return;
        }
        if (!release) {
          release = action(tr('release'), async () => {
            if (closing || !(await confirmAction(() => tr('close_confirm')))) return;
            closing = true;
            release.disabled = true;
            checkClose.textContent = tr('closing');
            try {
              const closed = await api('POST', '/sessions/' + job.session + '/close');
              closeUnknown = closed.state !== 'closed' && closed.state !== 'closing';
            } catch {
              closeUnknown = true;
              checkClose.textContent = tr('close_error');
            } finally {
              closing = false;
              release.disabled = false;
              sync();
            }
          });
          controls.append(release);
        }
        checkClose.textContent = tr('open');
        finish(index);
      } catch (e) {
        if (e.httpStatus === 404 || e.httpStatus === 403) {
          info.textContent = tr('no_storage');
          finish(index);
          return;
        }
        if (checked) checkClose.textContent = tr('close_error');
        else info.textContent = tr('lost');
        schedule(3500);
      }
    }
    void sync();
  });
}
