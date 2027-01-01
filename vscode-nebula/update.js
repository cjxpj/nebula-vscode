'use strict';

// 扩展自更新：扩展源码与安装包都在独立仓库 nebula-vscode，从仓库 vscode/ 目录读取最新 vsix 版本，
// 发现新版本时提示用户下载并用 VS Code 扩展安装命令安装。
const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const vscode = require('vscode');

const REPO_OWNER = 'cjxpj';
const REPO_NAME = 'nebula-vscode';
const BRANCH = 'main';
const PACKAGE_RE = /^n-language-(\d+\.\d+\.\d+)\.vsix$/i;
const LISTING_URL = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/vscode?ref=${BRANCH}`;
const RAW_BASE = `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${BRANCH}/vscode/`;
const MIRROR_PREFIX = 'https://gh-proxy.com/';

// 当前已安装扩展的版本号（取自扩展清单）。
function currentVersion() {
  return require('./package.json').version;
}

// 比较两个语义化版本号：a 大于 b 返回 1，小于返回 -1，相等返回 0。
function compareVersions(a, b) {
  const pa = String(a || '').split('.').map((part) => parseInt(part, 10) || 0);
  const pb = String(b || '').split('.').map((part) => parseInt(part, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) {
      return x > y ? 1 : -1;
    }
  }
  return 0;
}

// 从 GitHub contents 接口返回的文件列表里挑出版本号最高的安装包。
function pickLatestPackage(listing) {
  if (!Array.isArray(listing)) {
    return null;
  }
  let best = null;
  for (const item of listing) {
    const name = item && typeof item.name === 'string' ? item.name : '';
    const match = PACKAGE_RE.exec(name);
    if (!match) {
      continue;
    }
    const version = match[1];
    if (!best || compareVersions(version, best.version) > 0) {
      best = { name, version };
    }
  }
  return best;
}

// 发起 GET 请求并返回完整字节，自动跟随跳转。
function requestBuffer(url, redirects = 3) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: {
        'User-Agent': 'nebula-vscode-extension',
        Accept: 'application/vnd.github+json',
      },
      timeout: 15000,
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects > 0) {
        res.resume();
        const next = new URL(res.headers.location, url).toString();
        resolve(requestBuffer(next, redirects - 1));
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`请求 ${url} 返回 HTTP ${res.statusCode}`));
        return;
      }
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve(Buffer.concat(chunks)));
    });
    req.on('timeout', () => {
      req.destroy(new Error('请求超时'));
    });
    req.on('error', reject);
  });
}

// 先直连 GitHub，失败后改走镜像地址。
async function requestWithMirror(url) {
  const candidates = [url];
  if (url.startsWith('https://')) {
    candidates.push(MIRROR_PREFIX + url);
  }
  let lastError;
  for (const candidate of candidates) {
    try {
      return await requestBuffer(candidate);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

// 查询 nebula-vscode 仓库 vscode/ 目录，返回最新安装包名称与版本。
async function fetchLatestPackage() {
  const body = await requestWithMirror(LISTING_URL);
  let listing;
  try {
    listing = JSON.parse(body.toString('utf8'));
  } catch (error) {
    throw new Error(`解析仓库文件列表失败：${error.message}`);
  }
  if (listing && listing.message && !Array.isArray(listing)) {
    throw new Error(`仓库接口返回错误：${listing.message}`);
  }
  const latest = pickLatestPackage(listing);
  if (!latest) {
    throw new Error('nebula-vscode 仓库 vscode/ 下没有找到 n-language-*.vsix');
  }
  return latest;
}

// 下载指定安装包到临时目录，返回本地文件路径。
async function downloadPackage(name) {
  const dir = path.join(os.tmpdir(), 'nebula-vscode-update');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name);
  const url = RAW_BASE + encodeURIComponent(name);
  const data = await requestWithMirror(url);
  fs.writeFileSync(file, data);
  return file;
}

// 下载并安装新版本，成功后提示重载窗口。
async function installVersion(latest) {
  const task = async () => {
    const file = await downloadPackage(latest.name);
    try {
      await vscode.commands.executeCommand('workbench.extensions.installExtension', vscode.Uri.file(file));
    } catch (error) {
      const action = await vscode.window.showWarningMessage(
        `自动安装失败，请手动安装：${file}`,
        '打开所在文件夹'
      );
      if (action === '打开所在文件夹') {
        await vscode.commands.executeCommand('revealFileInOS', vscode.Uri.file(file));
      }
      return false;
    }
    const action = await vscode.window.showInformationMessage(
      `Rust Nebula 插件已更新到 v${latest.version}`,
      '重新加载窗口'
    );
    if (action === '重新加载窗口') {
      await vscode.commands.executeCommand('workbench.action.reloadWindow');
    }
    return true;
  };
  if (typeof vscode.window.withProgress === 'function' && vscode.ProgressLocation) {
    return vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: `正在更新 Rust Nebula 插件 v${latest.version}…` },
      task
    );
  }
  return task();
}

// 检查更新并比对仓库最新版本：有新版本时弹窗提示；silent 模式下相同版本不重复提醒。
async function checkForUpdate(options = {}) {
  const latest = await fetchLatestPackage();
  const current = currentVersion();
  if (compareVersions(latest.version, current) <= 0) {
    if (!options.silent) {
      vscode.window.showInformationMessage(`Rust Nebula 插件已是最新版本 v${current}`);
    }
    return null;
  }
  if (options.silent && options.lastNotified === latest.version) {
    return null;
  }
  const choice = await vscode.window.showInformationMessage(
    `Rust Nebula 插件有新版本 v${latest.version}（当前 v${current}）`,
    '下载并安装',
    '稍后'
  );
  if (choice === '下载并安装') {
    await installVersion(latest);
  }
  return latest;
}

module.exports = {
  currentVersion,
  compareVersions,
  pickLatestPackage,
  fetchLatestPackage,
  downloadPackage,
  installVersion,
  checkForUpdate,
};
