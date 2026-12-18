import * as React from 'react';

import { meta as enMeta } from '../../locale/en.json';
import { meta as zhMeta } from '../../locale/zh.json';
import type { ClientContext } from './context';
import type { AddressError } from './hooks/use-port-settings';
import type { OpenError } from './lib/session';
import type { PortError } from '../shared';

const zh = {
  title: zhMeta.title,

  common: {
    loading: '加载中',
    save: '保存',
    saving: '保存中…',
    saved: '已保存',
    cancel: '取消',
    reload: '重新加载',
    retry: '重试',
  },

  browser: {
    label: '在浏览器中打开',
    hint: '默认浏览器将获得 DSH 的完整访问权限',
    pending: '打开中…',
  },

  port: {
    edit: '编辑端口',
    editAddress: (address: string) => `编辑端口，当前为 ${address}`,
    address: '访问地址',
    reset: '恢复默认',
    override: '端口由 DSH 配置指定',
    invalid: '端口设置无效，请重新保存',
    restart: (port: number) => (port ? `重启 DSH 后使用端口 ${port}` : '重启 DSH 后使用默认端口'),
    fallback: (port: number, active: number) => `端口 ${port} 不可用，已改用端口 ${active}`,
  },

  key: {
    title: '登录密钥',
    hint: '在其他设备打开 DSH 时粘贴此密钥登录。它可完全访问 DSH，重启 DSH 后失效',
    show: '显示密钥',
    hide: '隐藏密钥',
    copy: '复制',
    copied: '已复制',
  },

  errors: {
    address: '只能修改端口号',
    port: '请输入 1024 到 65535 之间的端口',
    blocked: '浏览器不允许使用此端口，请更换',
    busy: '端口不可用，请更换',
    conflict: '端口设置已更改，请重新加载',
    read: '无法读取端口设置，请重试',
    write: '保存失败，请检查文件权限',
    network: '无法连接 DSH，请重试',
    link: '无法生成本机登录链接，请检查“设置 → 远程连接”',
  } satisfies Record<PortError | AddressError | OpenError, string>,
};

const en: typeof zh = {
  title: enMeta.title,

  common: {
    loading: 'Loading',
    save: 'Save',
    saving: 'Saving…',
    saved: 'Saved',
    cancel: 'Cancel',
    reload: 'Reload',
    retry: 'Retry',
  },

  browser: {
    label: 'Open in browser',
    hint: 'Your default browser will have full access to DSH',
    pending: 'Opening…',
  },

  port: {
    edit: 'Edit port',
    editAddress: (address) => `Edit port, currently ${address}`,
    address: 'Address',
    reset: 'Reset to default',
    override: 'Port set by the DSH configuration',
    invalid: 'Port settings are invalid; save again',
    restart: (port) => (port ? `Restart DSH to use port ${port}` : 'Restart DSH to use the default port'),
    fallback: (port, active) => `Port ${port} is unavailable; using port ${active}`,
  },

  key: {
    title: 'Sign-in key',
    hint: 'Paste this key to sign in to DSH on another device. It grants full access to DSH and expires when DSH restarts',
    show: 'Show key',
    hide: 'Hide key',
    copy: 'Copy',
    copied: 'Copied',
  },

  errors: {
    address: 'Only the port can be changed.',
    port: 'Enter a port from 1024 to 65535.',
    blocked: 'Browsers block this port. Try another.',
    busy: 'This port is unavailable. Try another.',
    conflict: 'Port settings changed. Reload to continue.',
    read: 'Could not read port settings. Try again.',
    write: 'Could not save. Check file permissions.',
    network: 'Could not reach DSH. Try again.',
    link: 'Could not create a sign-in link. Check Settings → Remote connection.',
  },
};

type Locale = ClientContext['locale'];

const select = (language: string) => (language.startsWith('zh') ? zh : en);
let source: Locale | undefined;

// Reassigned when the host language changes; modules read it at render time.
export let text = select(document.documentElement.lang);

export function bindLocale(locale: Locale) {
  source = locale;
  current();
  // Slot labels read `text` outside React, so keep it current even when no view re-renders.
  locale.subscribe(current);
}

function current() {
  if (source) text = select(source.getSnapshot().active);
  return text;
}

function subscribe(notify: () => void) {
  return source ? source.subscribe(notify) : () => {};
}

/** Re-renders a slot view when the host language changes. */
export function localized<P extends object>(View: React.ComponentType<P>) {
  return function Localized(props: P) {
    React.useSyncExternalStore(subscribe, current);
    return React.createElement(View, props);
  };
}
