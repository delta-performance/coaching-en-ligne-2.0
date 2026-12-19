const { spawn } = require('node:child_process');

const executable = require('electron');
const childEnv = { ...process.env };
delete childEnv.ELECTRON_RUN_AS_NODE;

const child = spawn(executable, ['.'], {
  env: childEnv,
  stdio: 'inherit',
  windowsHide: false
});

child.once('error', error => {
  console.error('Impossible de lancer Electron.', error);
  process.exitCode = 1;
});

child.once('exit', (code, signal) => {
  if (signal) {
    console.error(`Electron s’est arrêté avec le signal ${signal}.`);
    process.exitCode = 1;
  } else {
    process.exitCode = code ?? 1;
  }
});

['SIGINT', 'SIGTERM'].forEach(signal => {
  process.on(signal, () => child.kill(signal));
});
