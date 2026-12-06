import { expect, test, vi } from 'vitest';
import { applyUpdate, watchForUpdate } from './web.ts';

function fakeWorker(state = 'installing') {
  const target = new EventTarget();
  return Object.assign(target, { state, postMessage: vi.fn() });
}
function fakeRegistration(waiting: unknown = null) {
  const reg = Object.assign(new EventTarget(), { waiting, installing: null as unknown });
  return reg as unknown as ServiceWorkerRegistration & { waiting: unknown; installing: unknown };
}

test('a waiting worker behind a running one is offered', () => {
  const onWaiting = vi.fn();
  watchForUpdate(
    fakeRegistration(fakeWorker('installed')),
    { controller: {} as ServiceWorker },
    onWaiting
  );
  expect(onWaiting).toHaveBeenCalledOnce();
});

test('the first install is not an update', () => {
  const onWaiting = vi.fn();
  watchForUpdate(fakeRegistration(fakeWorker('installed')), { controller: null }, onWaiting);
  expect(onWaiting).not.toHaveBeenCalled();
});

test('a worker that finishes installing later is offered', () => {
  const onWaiting = vi.fn();
  const reg = fakeRegistration();
  watchForUpdate(reg, { controller: {} as ServiceWorker }, onWaiting);
  const worker = fakeWorker();
  reg.installing = worker as never;
  reg.dispatchEvent(new Event('updatefound'));
  worker.state = 'installed';
  reg.waiting = worker as never;
  worker.dispatchEvent(new Event('statechange'));
  expect(onWaiting).toHaveBeenCalledOnce();
});

test('updating asks the worker to skip waiting, then reloads when it takes control', () => {
  const worker = fakeWorker('installed');
  const container = new EventTarget() as ServiceWorkerContainer;
  const reload = vi.fn();
  applyUpdate({ waiting: worker as unknown as ServiceWorker }, container, reload);
  expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
  expect(reload).not.toHaveBeenCalled();
  container.dispatchEvent(new Event('controllerchange'));
  expect(reload).toHaveBeenCalledOnce();
});
