import { t, formatDate, formatNumber } from './i18n.js';
import { openModal, closeModal, modalOpen, confirmAction } from './components.js';

const tr = (key, params) => t('ui.runner_' + key, params);
const node = (tag, text, css) => {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (css) n.className = css;
  return n;
};
function button(key, click, css = '') {
  const b = node('button', tr(key), css);
  b.type = 'button';
  b.dataset.runnerAction = key;
  b.onclick = click;
  return b;
}
function line(...items) {
  const bar = node('div', null, 'runner-actions');
  bar.append(...items);
  return bar;
}
function status(value) {
  const good = ['online', 'succeeded', 'completed','applied','consumed'].includes(value);
  const bad = ['failed', 'uncertain', 'revoked', 'expired','denied'].includes(value);
  return node('span', tr('state_' + value), 'badge ' + (good ? 'good' : bad ? 'bad' : ''));
}
function info(title, value) {
  const box = node('div', null, 'runner-info');
  box.append(node('span', tr(title), 'hint'), node('code', value));
  return box;
}
function section(key, controls) {
  const block = node('section', null, 'runner-section');
  const header = node('div', null, 'runner-heading');
  header.append(node('h2', tr(key)));
  if (controls) header.append(controls);
  block.append(header);
  return block;
}
function copyButton(text, key = 'copy') {
  return button(key, async (e) => {
    const b = e.currentTarget;
    try {
      await navigator.clipboard.writeText(text);
      b.textContent = tr('copied');
    } catch {
      b.textContent = tr('copy_failed');
    }
    setTimeout(() => {
      b.textContent = tr(key);
    }, 2200);
  });
}
function guide() {
  const link = node('a', tr('guide'), 'button-link');
  link.href = 'https://github.com/NexusFox88/Hexagon/blob/main/docs/connected-runner.md';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}
function selection(label, items) {
  const select = node('hx-select');
  select.setAttribute('aria-label', tr(label));
  select.setOptions(items);
  return select;
}
function dialog(title, submit, setup) {
  const layer = node('div', null, 'modal-layer');
  layer.id = 'runner-dialog';
  layer.hidden = true;
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-modal', 'true');
  layer.setAttribute('aria-labelledby', 'runner-dialog-title');
  const form = node('form', null, 'modal-panel compact runner-modal');
  form.noValidate = true;
  const heading = node('div', null, 'dialog-heading');
  const h = node('h2', tr(title));
  h.id = 'runner-dialog-title';
  heading.append(h);
  const body = node('div', null, 'dialog-body');
  const actions = node('div', null, 'dialog-footer');
  const error = node('p', null, 'inline-error');
  error.setAttribute('role', 'alert');
  error.tabIndex = -1;
  error.hidden = true;
  const close = () => {
    if (layer.isConnected) closeModal(layer.id);
  };
  const cancel = button('dismiss', close);
  const ok = button(submit, null, 'primary');
  ok.type = 'submit';
  actions.append(cancel, ok);
  form.append(heading, body, actions);
  layer.append(form);
  document.body.append(layer);
  const closed = () => {
    close();
  };
  layer.addEventListener(
    'close',
    () => {
      window.removeEventListener('hashchange', closed);
      document.removeEventListener('localechange', closed);
      layer.replaceChildren();
      layer.remove();
    },
    { once: true },
  );
  document.addEventListener('localechange', closed);
  window.addEventListener('hashchange', closed);
  const execute = setup({ body, actions, close, ok, layer });
  body.append(error);
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (ok.disabled || !ok.isConnected) return;
    error.hidden = true;
    ok.disabled = true;
    try {
      await execute();
    } catch (e) {
      error.textContent = e.message;
      error.hidden = false;
      error.focus();
    } finally {
      ok.disabled = false;
    }
  };
  openModal(layer.id);
}
function field(body, label) {
  const name = node('label', tr(label));
  name.htmlFor = 'runner-entry';
  const input = node('input');
  input.type = 'text';
  input.id = name.htmlFor;
  input.autocomplete = 'off';
  body.append(name, input);
  return input;
}
function pair(api) {
  dialog('pair', 'generate', ({ body, actions, close, layer }) => {
    body.append(node('p', tr('pair_help'), 'hint'));
    const input = field(body, 'workspace');
    input.placeholder = 'shop';
    input.maxLength = 192;
    body.append(node('p', tr('workspace_help'), 'hint'));
    return async () => {
      const ref = input.value.trim();
      if (!/^[a-zA-Z0-9][a-zA-Z0-9._:/@-]{0,191}$/.test(ref)) throw new Error(tr('invalid_workspace'));
      const result = await api('POST', '/runners/invitations', { workspace_ref: ref });
      if (!layer.isConnected) return;
      const code = copyButton(result.code, 'copy_code');
      const cmd = `python -m hexagon.runner --state ./private-device pair --server ${location.origin} --config ./tasks.json --allow-workspace ${ref}`;
      const serve = 'python -m hexagon.runner --state ./private-device serve';
      const language = node('p', tr('expires', { time: formatDate(result.expires_at, true) }), 'hint');
      body.replaceChildren(
        node('p', tr('pair_step')),
        node('code', cmd, 'runner-command'),
        line(copyButton(cmd, 'copy_command'), guide()),
        node('p', tr('invite_step')),
        line(code, language),
        node('p', tr('serve_step')),
        node('code', serve, 'runner-command'),
        line(copyButton(serve, 'copy_command')),
      );
      actions.replaceChildren(button('done', close, 'primary'));
      code.focus();
      const expires = setTimeout(
        () => {
          code.disabled = true;
          language.textContent = tr('expired');
        },
        Math.max(0, Date.parse(result.expires_at) - Date.now()),
      );
      layer.addEventListener('close', () => clearTimeout(expires), { once: true });
    };
  });
}
function dispatch(api, device) {
  dialog('start', 'start', ({ body, close }) => {
    body.append(
      info('workspace', device.workspace_ref),
      info('device', device.id),
      node('label', tr('task')),
    );
    const tasks = selection(
      'task',
      device.tasks.map((task) => ({ label: task.id, value: task.id })),
    );
    const hint = node('p', null, 'hint');
    const update = () => {
      const task = device.tasks.find((x) => x.id === tasks.value);
      hint.textContent = tr(task?.mode === 'git' ? 'review_help' : 'fixed_help');
    };
    body.append(tasks, hint);
    tasks.onchange = update;
    update();
    const external_id = crypto.randomUUID();
    return async () => {
      const task = tasks.value;
      const run = await api('POST', '/runners/start', {
        workspace_ref: device.workspace_ref,
        runner_id: device.id,
        task,
        external_id,
      });
      close();
      location.hash = '#runners?run=' + run.id;
    };
  });
}
function reconcile(api, endpoint, refresh) {
  dialog('reconcile', 'abandon', ({ body, close }) => {
    body.append(node('p', tr('reconcile_help')));
    const input = field(body, 'evidence');
    const label = node('button', tr('verified'), 'runner-check');
    label.type = 'button';
    label.setAttribute('role', 'checkbox');
    label.setAttribute('aria-checked', 'false');
    label.onclick = () =>
      label.setAttribute('aria-checked', String(label.getAttribute('aria-checked') !== 'true'));
    body.append(label);
    return async () => {
      if (
        label.getAttribute('aria-checked') !== 'true' ||
        input.value.includes('..') ||
        !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,95}$/.test(input.value.trim())
      )
        throw new Error(tr('evidence_needed'));
      await api('POST', endpoint + '/decision', {
        decision: 'abandon',
        verified_stopped: true,
        evidence: input.value.trim(),
      });
      close();
      refresh();
    };
  });
}
function table(headers, rows) {
  const wrap = node('div', null, 'table-wrap runner-table');
  const grid = node('table'),
    thead = node('thead'),
    head = node('tr'),
    tbody = node('tbody');
  headers.forEach((h) => head.append(node('th', tr(h))));
  for (const items of rows) {
    const row = node('tr');
    items.forEach((item, i) => {
      const cell = node('td');
      cell.dataset.label = tr(headers[i]);
      cell.append(item);
      row.append(cell);
    });
    tbody.append(row);
  }
  thead.append(head);
  grid.append(thead, tbody);
  wrap.append(grid);
  return wrap;
}
function nameplate(title, caption) {
  const box = node('div', null, 'runner-name');
  box.append(node('strong', title), node('span', caption, 'hint'));
  return box;
}

async function confirmPost(key, params, post, rerender, notice) {
  if (!(await confirmAction(() => tr('confirm_' + key, params)))) return;
  try {
    await post();
    await rerender();
  } catch (error) {
    notice(error);
  }
}

function overview({ devices, runs, offset, next }, api, refresh, notice) {
  const container = node('div', null, 'runner-screen');
  const register = button('pair', () => pair(api), 'primary');
  const devicesBlock = section('devices', line(guide(), register));
  if (!devices.length) {
    const empty = node('div', null, 'runner-empty');
    empty.append(node('h3', tr('empty_title')), node('p', tr('empty_text'), 'hint'));
    const steps = node('ol');
    for (const step of ['step1', 'step2', 'step3']) steps.append(node('li', tr(step)));
    empty.append(steps);
    devicesBlock.append(empty);
  } else {
    devicesBlock.append(
      table(
        ['workspace', 'platform', 'tasks', 'seen', 'actions'],
        devices.map((device) => {
          const actions = line();
          const active = !['revoked', 'expired'].includes(device.status);
          if (active) actions.append(button('start', () => dispatch(api, device)));
          if (device.status !== 'revoked')
            actions.append(
              button(
                'revoke',
                () =>
                  confirmPost(
                    'revoke',
                    { name: device.workspace_ref },
                    () => api('POST', '/runners/' + device.id + '/revoke'),
                    refresh,
                    notice,
                  ),
                'danger',
              ),
            );
          const identity = node('div', null, 'runner-name');
          const details = node('details');
          const summary = node('summary', device.workspace_ref);
          details.append(
            summary,
            node('code', device.id),
            copyButton(device.id, 'copy_id'),
            node('span', tr('valid_until', { time: formatDate(device.expires_at) }), 'hint'),
          );
          identity.append(details, status(device.status));
          return [
            identity,
            { windows: 'Windows', darwin: 'macOS', linux: 'Linux' }[device.platform] || device.platform,
            device.tasks.map((x) => x.id).join(', '),
            formatDate(device.last_seen),
            actions,
          ];
        }),
      ),
    );
  }
  container.append(devicesBlock);
  const inspect=section('inspect');
  const form=node('form',null,'runner-actions');
  form.noValidate=true;
  const field=node('input');
  field.placeholder=tr('run');
  field.setAttribute('aria-label',tr('run'));
  const open=button('open',null);
  open.type='submit';
  const error=node('span','','hint');
  error.setAttribute('role','alert');
  form.onsubmit=(event)=>{
    event.preventDefault();
    const value=field.value.trim().toLowerCase();
    if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value)){
      error.textContent=tr('invalid_run');
      field.focus();
      return;
    }
    location.hash='#runners?run='+value;
  };
  form.append(field,open,error);
  inspect.append(form);
  container.append(inspect);
  if (devices.length || runs.length || offset) {
    const jobs = section('activity');
    const pager = line();
    if (offset > 0 || next !== null) {
      for (const [key, n] of [
        ['previous', Math.max(0, offset - 25)],
        ['next', next],
      ]) {
        const link = node('a', tr(key), 'button-link');
        if (n !== null && n !== offset) {
          link.href = '#runners?offset=' + n;
          pager.append(link);
        }
      }
    }
    if (runs.length)
      jobs.append(
        table(
          ['workspace', 'operation', 'status', 'updated', 'actions'],
          runs.map((row) => {
            const link = node('a', tr('open'), 'button-link');
            link.href = '#runners?run=' + row.run_id;
            link.setAttribute('aria-label', tr('open_named', { name: row.workspace_ref, task: row.task }));
            const state =
              row.run_state === 'running'
                ? row.delivery && ['succeeded', 'failed'].includes(row.state)
                  ? 'decision'
                  : row.state
                : row.run_state;
            return [
              nameplate(row.workspace_ref, row.external_id),
              nameplate(row.task, tr('op_' + row.operation)),
              status(state),
              formatDate(row.updated_at),
              link,
            ];
          }),
        ),
      );
    else jobs.append(node('p', tr('no_tasks'), 'hint'));
    if (pager.children.length) jobs.append(pager);
    container.append(jobs);
  }
  return container;
}

function counts(tests) {
  return tr(
    'counts',
    Object.fromEntries(Object.entries(tests).map(([key, value]) => [key, formatNumber(value)])),
  );
}
function revisionBlock(a) {
  const review = a.review;
  const controls = line(copyButton(a.proposal.revision, 'copy_revision'));
  if (review)
    controls.prepend(
      button('download', () => {
        const link = document.createElement('a');
        const url = URL.createObjectURL(new Blob([review.diff], { type: 'text/plain;charset=utf-8' }));
        link.href = url;
        link.download = 'change-' + a.proposal.revision.slice(0, 12) + '.patch';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      }),
    );
  const block = section('changes', controls);
  const metadata = node('div', null, 'runner-grid');
  const hashes = node('details', null, 'runner-identifiers');
  const refs = node('div', null, 'runner-grid');
  refs.append(info('base', a.proposal.base), info('patch', a.proposal.patch));
  hashes.append(node('summary', tr('revision', { id: a.proposal.revision.slice(0, 12) })), refs);
  block.append(hashes);
  if (review) {
    if (review.diff.includes('GIT binary patch')) block.append(node('p', tr('binary_warning'), 'hint'));
    metadata.append(info('branch', review.branch), info('remote', review.remote || tr('none')));
    const command = review.command
      .map((arg) => (/^[a-zA-Z0-9_./{}=-]+$/.test(arg) ? arg : JSON.stringify(arg)))
      .join(' ');
    block.append(metadata, info('command', command));
    const code = node('pre', null, 'runner-diff');
    code.tabIndex = 0;
    code.setAttribute('aria-label', tr('changes'));
    for (const entry of review.diff.split('\n')) {
      const css = entry.startsWith('@@')
        ? 'range'
        : entry.startsWith('+')
          ? 'added'
          : entry.startsWith('-')
            ? 'removed'
            : '';
      code.append(node('span', entry + '\n', css));
    }
    block.append(code);
  } else {
    hashes.open = true;
    block.append(node('p', tr('outside'), 'hint'));
  }
  return block;
}
function operationDetail({run, operations, cursor, nextCursor}, api, refresh, notice) {
  const root=node('div',null,'runner-screen');
  const header=node('div',null,'runner-heading');
  header.append(node('code',run.executor+' / '+run.external_id),status(run.state));
  root.append(header,line(info('run',run.id),copyButton(run.id,'copy_run')));
  if (!operations.length) root.append(node('p',tr('no_operations'),'hint'));
  for(const item of operations){
    const delivery=item.operation_id.startsWith('inbox_');
    const pending=['waiting','approved'].includes(item.state);
    const expired=pending && item.expires_at && Date.parse(item.expires_at)<=Date.now();
    const badge=expired?'expired':delivery?({approved:'unread',active:'active',applied:'consumed'}[item.state]||item.state):item.state;
    const block=section(delivery?'delivery':'job_step',status(badge));
    const grid=node('div',null,'runner-grid');
    grid.append(info('step_key',item.operation_id),info('intent_ref',item.intent_ref),
      info('generation',item.generation),info('step_version',item.version));
    if(item.stop_id)grid.append(info('stopped_ref',item.stop_id),info('effect_ref',item.receipt_id));
    block.append(grid);
    if(item.state==='active')block.append(node('p',tr('no_retry'),'hint'));
    if(pending && !delivery && run.state==='running'){
      block.append(node('p',tr('expires',{time:formatDate(item.expires_at)}),'hint'));
      const actions=line();
      for(const allow of [true,false]){
        if(allow && (expired||item.state!=='waiting'))continue;
        const key=allow?'allow_step':'block_step';
        const {operation_id,intent_ref,generation,version}=item;
        const control=button(key,()=>confirmPost(key,{step:operation_id,intent:intent_ref},
          ()=>api('POST','/external-runs/'+run.id+'/operations/decision',
            {action:'decide',operation_id,intent_ref,generation,version,allow}),refresh,notice));
        control.dataset.runnerAction=key+'_'+item.operation_id;
        actions.append(control);
      }
      block.append(actions);
    }
    root.append(block);
  }
  const nav=line();
  for (const [key,after] of [['first_page',cursor?'':null],['next',nextCursor]]){
    if(after===null)continue;
    const link=node('a',tr(key),'button-link');
    link.href='#runners?run='+run.id+(after?'&after='+encodeURIComponent(after):'');
    nav.append(link);
  }
  root.append(nav);
  return root;
}

function detail(data, api, refresh, notice) {
  const {run,actions}=data;
  if(!actions.length)return operationDetail(data,api,refresh,notice);
  const screen = node('div', null, 'runner-screen');
  const a = actions.at(-1);
  const base = '/external-runs/' + run.id,
    url = base + '/actions/' + a.action_id;
  const controls = line();
  const header = node('div', null, 'runner-heading');
  const identity = node('div', null, 'runner-heading');
  identity.append(node('code', run.workspace_ref + ' / ' + a.task), status(run.state));
  const identifiers = node('details', null, 'runner-identifiers');
  identifiers.append(node('summary', tr('identifiers')));
  const grid = node('div', null, 'runner-grid');
  grid.append(info('device', a.runner_id), info('run', run.id));
  identifiers.append(grid);
  header.append(identity, line(identifiers, copyButton(run.id, 'copy_run')));
  screen.append(header);
  const stage = section('op_' + a.operation, status(a.state));
  const params = {
    name: run.workspace_ref,
    branch: a.review?.branch || '',
    remote: a.review?.remote || '',
    revision: (a.approval || a.proposal?.revision || '').slice(0, 12),
  };
  const ask = (key, path, payload, css = '') =>
    controls.append(
      button(key, () => confirmPost(key, params, () => api('POST', path, payload), refresh, notice), css),
    );
  const deliver = (key, css = '') =>
    ask(key, url + '/delivery', { operation: key === 'local' ? 'keep' : key, revision: a.approval }, css);
  const text = (key) => stage.append(node('p', tr(key, params), 'hint'));
  if (a.receipt?.tests) stage.append(node('p', counts(a.receipt.tests), 'runner-counts'));
  if (a.receipt?.commit) stage.append(info('hash', a.receipt.commit));
  if (a.receipt && a.state === 'failed') text('reason_' + a.receipt.reason);
  const shown = actions.findLast((action) => action.operation === 'check' && action.proposal);

  if (a.delivery && a.state === 'rejected' && run.state === 'failed') text('reason_policy');
  if (a.state === 'uncertain') {
    text('uncertain');
    controls.append(button('reconcile', () => reconcile(api, url, refresh)));
  } else if (run.state === 'cancelling') text('stopping');
  else if (run.state === 'running') {
    if (a.state === 'review') {
      text(
        a.deadline && Date.parse(a.deadline) < Date.now()
          ? 'expired_review'
          : a.delivery
            ? 'review_intro'
            : 'review_check',
      );
      for (const decision of a.deadline && Date.parse(a.deadline) < Date.now()
        ? ['reject']
        : ['approve', 'reject'])
        ask(
          decision,
          url + '/decision',
          { decision, revision: a.proposal.revision },
          decision === 'approve' ? 'primary' : 'danger',
        );
    } else if (
      a.delivery &&
      a.operation === 'check' &&
      a.approval &&
      ['succeeded', 'failed'].includes(a.state)
    ) {
      if (a.state === 'succeeded') {
        text('after_test');
        deliver('commit', 'primary');
      } else if (a.receipt?.reason === 'test_failed' && a.review?.can_repair && a.attempt < 2) {
        if (new Date(a.deadline) > new Date()) {
          stage.append(
            node(
              'p',
              tr('budget', { count: formatNumber(2 - a.attempt), time: formatDate(a.deadline, true) }),
              'hint',
            ),
          );
          deliver('repair', 'primary');
        } else text('expired_repair');
      }
      deliver('keep');
    } else if (a.delivery && a.operation === 'commit' && a.state === 'succeeded') {
      text('after_commit');
      if (a.review?.remote) deliver('push', 'primary');
      deliver('local');
      deliver('undo', 'danger');
    } else if (!a.delivery && ['succeeded', 'failed', 'rejected'].includes(a.state)) {
      const ok = a.state === 'succeeded';
      ask(
        ok ? 'complete' : 'fail',
        base + '/finish',
        { state: ok ? 'completed' : 'failed', data: {}, source_id: 'console-finish' },
        'primary',
      );
    } else if (['queued', 'running', 'leased'].includes(a.state)) text('wait');
    if (!controls.children.length) ask('cancel', base + '/cancel', undefined, 'danger');
  } else if (run.state === 'completed' && a.delivery) text('done_' + a.operation);
  if (controls.children.length) stage.append(controls);
  screen.append(stage);
  if (shown) screen.append(revisionBlock(shown));
  const timeline = section('history');
  timeline.append(
    table(
      ['operation', 'status', 'receipt', 'updated'],
      actions
        .slice()
        .reverse()
        .map((action) => {
          const receipt = action.receipt;
          const paper = node('div', null, 'runner-name');
          if (receipt?.tests) paper.append(node('span', counts(receipt.tests)));
          if (receipt?.commit) paper.append(node('code', receipt.commit));
          if (receipt)
            paper.append(
              node(
                'span',
                tr('elapsed', {
                  ms: formatNumber(receipt.duration_ms),
                  code: receipt.exit_code ?? tr('none'),
                }),
                'hint',
              ),
            );
          else paper.append(node('span', tr('none'), 'hint'));
          const item = nameplate(tr('op_' + action.operation), action.action_id);
          if (action.proposal) item.append(copyButton(action.proposal.revision, 'copy_revision'));
          return [item, status(action.state), paper, formatDate(action.updated_at)];
        }),
    ),
  );
  screen.append(timeline);
  return screen;
}

let active = 0;
export async function renderRunners(root, api, refresh, notice) {
  const route = location.hash,
    instance = ++active;
  const query = new URLSearchParams(route.split('?')[1]);
  const id = query.get('run');
  if (id && !/^[0-9a-f-]{36}$/.test(id)) throw new Error(tr('error_changed'));
  const offset = Math.max(0, Math.min(1000000, Number.parseInt(query.get('offset'), 10) || 0));
  const current = () => location.hash === route && instance === active;
  let screen,
    previous = '';
  async function update() {
    if (!current() || (screen && !screen.isConnected)) return;
    if (screen && (modalOpen() || document.hidden)) return later();
    let data,
      live = true;
    if (id) {
      const base = '/external-runs/' + id;
      const [run, history] = await Promise.all([api('GET', base), api('GET', base + '/actions')]);
      const cursor=query.get('after')||'';
      const page=history.actions.length?null:await api('GET',base+'/operations'+(cursor?'?after='+encodeURIComponent(cursor):''));
      data = {
        cursor,operations:page?.operations,nextCursor:page?.next_after,
        approvalsExpired:page?.operations.filter(o=>o.expires_at && Date.parse(o.expires_at)<=Date.now()).length,
        run,
        actions: history.actions,
        expired: history.actions.some((a) => a.deadline && Date.parse(a.deadline) < Date.now()),
      };
      live = ['running', 'cancelling'].includes(run.state);
    } else {
      const [devices, activity] = await Promise.all([
        api('GET', '/runners'),
        api('GET', '/runners/activity?offset=' + offset),
      ]);
      data = { devices: devices.runners, runs: activity.runs, offset, next: activity.next_offset };
    }
    if (!current() || (screen && !screen.isConnected)) return;
    const signature = JSON.stringify(data, (key, value) =>
      key === 'last_seen' ? Math.floor(Date.parse(value) / 60000) : value,
    );
    if (
      screen &&
      (modalOpen() ||
        (!id &&
          (screen.querySelector('details[open]') || screen.querySelector('input')?.value ||
            (screen.contains(document.activeElement) && document.activeElement.matches(':focus-visible')))))
    )
      return later();
    if (signature !== previous) {
      const focus = screen?.contains(document.activeElement) && document.activeElement.dataset.runnerAction;
      const top = root.scrollTop;
      screen = (id ? detail : overview)(data, api, refresh, notice);
      const open = Array.from(root.querySelectorAll('.runner-identifiers'), (node) => node.open);
      root.replaceChildren(screen);
      if (previous)
        screen.querySelectorAll('.runner-identifiers').forEach((item, index) => {
          if (open[index]) item.open = true;
        });
      if (previous) root.scrollTop = top;
      if (focus)
        (
          screen.querySelector('[data-runner-action="' + focus + '"]') || screen.querySelector('button')
        )?.focus({ preventScroll: true });
      previous = signature;
    }
    if (live) later();
  }
  function later() {
    setTimeout(
      () =>
        update().catch((error) => {
          if (!current() || !screen?.isConnected) return;
          if (!screen.querySelector('[role=alert]')) {
            const banner = node('p', tr('outdated'), 'inline-error');
            banner.setAttribute('role', 'alert');
            screen.prepend(banner);
          }
          previous = '';
          if (error.httpStatus !== 401 && error.httpStatus !== 403) later();
        }),
      id ? 1600 : 4000,
    );
  }
  await update();
}
