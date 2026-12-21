#!/usr/bin/env node

const { Command } = require('commander');
const yaml = require('js-yaml');
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { spawnSync } = require('child_process');
const {
  getSpecsStatus,
  getSpec,
  listSpecs,
  createSpec,
  setActiveChangeSpec,
  unsetActiveChangeSpec,
  updateSpecStatus,
  createBranchFromActiveChangeSpec,
  dumpSpec,
  loadIssueRepresentation
} = require('../lib/spec-manager');
const { installSkills, getGlobalSkillsDir } = require('../lib/skill-installer');
const { resolveAndArchiveCli } = require('../lib/dashboard-archive');
const { scanWorkspace } = require('../lib/dashboard-scanner');
const { startDashboardServer } = require('../lib/dashboard-server');
const { resolveDashboardOptions, createDashboardRootsResolver } = require('../lib/config');
const {
  openBrowser, checkPort, recordDashboardProcess, startDashboardDaemon, restartDashboardDaemon, stopDashboardDaemon,
  getDashboardStatus, readDashboardLogs, installDashboardService, uninstallDashboardService
} = require('../lib/dashboard-daemon');
const packageJson = require('../package.json');

const program = new Command();

function getOptionalGlobalSkillsDir() {
  try {
    return getGlobalSkillsDir();
  } catch {
    return null;
  }
}

function hasDeployedSkills() {
  const skillsDir = getOptionalGlobalSkillsDir();
  if (!skillsDir || !fs.existsSync(skillsDir)) {
    return false;
  }

  return fs.readdirSync(skillsDir, { withFileTypes: true }).some(entry =>
    entry.isDirectory() && fs.existsSync(path.join(skillsDir, entry.name, 'SKILL.md'))
  );
}

function isFzfAvailable() {
  const result = spawnSync('fzf', ['--version'], { stdio: 'ignore' });
  return !result.error;
}

async function selectSpecInteractively(specs) {
  if (specs.length === 0) {
    throw new Error('No specs available');
  }

  const lines = specs.map(s => {
    const mark = s.active ? '* ' : '  ';
    return `${mark}${s.id}  [${s.status}]  ${s.name}`;
  });

  if (isFzfAvailable()) {
    const result = spawnSync('fzf', ['--height=40%', '--reverse', '--prompt=Select spec: '], {
      input: lines.join('\n'),
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'inherit']
    });

    if (result.status !== 0 || !result.stdout.trim()) {
      return null; // user cancelled
    }

    // Line format: "* <id>  [status]  Name" or "  <id>  [status]  Name"
    // Use end-trim only to preserve leading marker spaces for parsing.
    const selectedLine = result.stdout.trimEnd();
    const match = selectedLine.match(/^(?:\* |  )(\S+)/);
    if (!match) {
      return null;
    }

    return match[1];
  }

  // Fallback: numbered list via readline
  process.stderr.write('Select a spec:\n');
  specs.forEach((s, i) => {
    const mark = s.active ? '*' : ' ';
    process.stderr.write(`  ${mark} ${i + 1}. ${s.id}  [${s.status}]  ${s.name}\n`);
  });

  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stderr });
    rl.question('Enter number: ', answer => {
      rl.close();
      const num = parseInt(answer, 10);
      if (num >= 1 && num <= specs.length) {
        resolve(specs[num - 1].id);
      } else {
        resolve(null);
      }
    });
  });
}

program
  .name('zest-dev')
  .description('A lightweight, human-interactive development workflow for AI-assisted coding')
  .version(packageJson.version);

// zest-dev status
program
  .command('status')
  .description('Show project status')
  .action(() => {
    try {
      const status = getSpecsStatus();
      if (hasDeployedSkills()) {
        status.agent_hints = [
          'Run `zest-dev init` to update deployed skills.'
        ];
      }

      console.log(yaml.dump(status));
    } catch (error) {
      console.error('Error:', error.message);
      process.exit(1);
    }
  });

// zest-dev show <spec_id|active>
program
  .command('show <spec>')
  .description('Show spec details')
  .action((spec) => {
    try {
      const specData = getSpec(spec);
      console.log(yaml.dump(specData));
    } catch (error) {
      console.error('Error:', error.message);
      process.exit(1);
    }
  });

// zest-dev create <spec_slug>
program
  .command('create <slug>')
  .description('Create a new spec')
  .action((slug) => {
    try {
      const result = createSpec(slug);
      console.log(yaml.dump(result));
    } catch (error) {
      console.error('Error:', error.message);
      process.exit(1);
    }
  });

// zest-dev set-active [spec_id]
program
  .command('set-active [spec]')
  .alias('set-current')
  .description('Set the active change spec (interactive picker when no ID given)')
  .action(async (spec) => {
    try {
      if (!spec) {
        const specs = listSpecs();
        spec = await selectSpecInteractively(specs);
        if (!spec) {
          console.error('No spec selected.');
          process.exit(1);
        }
      }
      const result = setActiveChangeSpec(spec);
      console.log(yaml.dump(result));
    } catch (error) {
      console.error('Error:', error.message);
      process.exit(1);
    }
  });

// zest-dev unset-active
program
  .command('unset-active')
  .alias('unset-current')
  .description('Unset the active change spec')
  .action(() => {
    try {
      const result = unsetActiveChangeSpec();
      console.log(yaml.dump(result));
    } catch (error) {
      console.error('Error:', error.message);
      process.exit(1);
    }
  });

// zest-dev update <spec_id|active> <status>
program
  .command('update <spec> <status>')
  .description('Update spec status')
  .action((spec, status) => {
    try {
      const result = updateSpecStatus(spec, status);
      console.log(yaml.dump(result));
    } catch (error) {
      console.error('Error:', error.message);
      process.exit(1);
    }
  });

// zest-dev create-branch
program
  .command('create-branch')
  .description('Create and switch to a git branch from the active change spec slug')
  .action(() => {
    try {
      const result = createBranchFromActiveChangeSpec();
      console.log(yaml.dump(result));
    } catch (error) {
      console.error('Error:', error.message);
      process.exit(1);
    }
  });

// zest-dev dump <spec_id|active>
program
  .command('dump <spec>')
  .description('Dump a spec to an issue representation or forge issue')
  .option('--dry-run', 'Print the local Issue Spec Representation without creating an issue')
  .action((spec, options) => {
    try {
      const result = dumpSpec(spec, { dryRun: Boolean(options.dryRun) });
      console.log(yaml.dump(result, { lineWidth: -1 }));
    } catch (error) {
      console.error('Error:', error.message);
      process.exit(1);
    }
  });

// zest-dev load [issue]
program
  .command('load [issue]')
  .description('Load a spec from an issue representation or forge issue')
  .option('--from-file <path>', 'Load from a local Issue Spec Representation YAML file')
  .action((issue, options) => {
    try {
      const result = loadIssueRepresentation(issue, { fromFile: options.fromFile });
      console.log(yaml.dump(result, { lineWidth: -1 }));
    } catch (error) {
      console.error('Error:', error.message);
      process.exit(1);
    }
  });

// zest-dev init
program
  .command('init')
  .description('Install packaged skills to ~/.agents/skills')
  .action(() => {
    try {
      const result = installSkills();
      console.log(yaml.dump(result));
    } catch (error) {
      console.error('Error:', error.message);
      process.exit(1);
    }
  });

function dashboardOptions(roots, options) {
  return { cliRoots: roots, cliHost: options.host, cliPort: options.port, open: options.open };
}

for (const action of ['archive', 'unarchive']) {
  const archiving = action === 'archive';
  program
    .command(`${action} <target> [extra]`)
    .description(archiving
      ? 'Archive a project, task, or routine into a sibling archived/ directory'
      : 'Unarchive a project, task, or routine from a sibling archived/ directory')
    .option('--type <type>', 'Explicit target type: project, task, or routine')
    .option('-p, --project <project>', `Project slug or path when ${archiving ? 'archiving' : 'unarchiving'} a task or routine`)
    .option('-r, --root <roots...>', 'Workspace root(s) to resolve slugs')
    .option('--dry-run', 'Show the planned move without modifying disk')
    .option('--json', 'Output result as JSON')
    .action((target, extra, options) => {
      try {
        const result = resolveAndArchiveCli({
          action, target, extra, type: options.type, project: options.project,
          roots: options.root, dryRun: options.dryRun
        });
        if (options.json) {
          console.log(JSON.stringify(result, null, 2));
          return;
        }
        const verb = result.dryRun ? `[dry-run] Would ${action}` : (archiving ? 'Archived' : 'Unarchived');
        const linkSummary = result.updatedLinks > 0
          ? ` (${result.dryRun ? 'would update' : 'updated'} ${result.updatedLinks} relative ${result.updatedLinks === 1 ? 'link' : 'links'} in ${result.updatedFiles.length} ${result.updatedFiles.length === 1 ? 'file' : 'files'})`
          : '';
        console.log(`${verb} ${result.type} ${result.slug}: ${result.from} -> ${result.to}${linkSummary}`);
      } catch (error) {
        console.error('Error:', error.message);
        process.exitCode = 1;
      }
    });
}

function bindOptions(command) {
  return command
    .option('-p, --port <port>', 'Port to bind (0 for ephemeral; default: 4177)')
    .option('-H, --host <host>', 'Host to bind (default: 127.0.0.1)');
}

// Keep the parent action for arbitrary foreground roots. Commander must
// leave flags after a subcommand (especially status --json) to that command.
const dashboard = program.command('dashboard [roots...]')
  .alias('serve')
  .enablePositionalOptions()
  .description('Launch a local web dashboard aggregating projects and tasks');

bindOptions(dashboard)
  .option('--open', 'Open the dashboard in the default browser')
  .option('--json', 'Output aggregated overview JSON and exit')
  .action(async (roots, options) => {
    const resolved = resolveDashboardOptions(dashboardOptions(roots, options));
    const overview = scanWorkspace(resolved.roots);
    if (options.json) {
      console.log(JSON.stringify(overview, null, 2));
      return;
    }

    const source = roots.length ? resolved.roots : createDashboardRootsResolver(resolved);
    // Only the service process knows the bind overrides saved at install time.
    if (['launchd', 'systemd'].includes(process.env.ZEST_DEV_DASHBOARD_MANAGED)) {
      await checkPort(resolved);
    }
    const instance = await startDashboardServer(source, resolved);
    try {
      recordDashboardProcess(instance, resolved);
    } catch (error) {
      await instance.close();
      throw error;
    }
    const shutdown = () => instance.close();
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);

    const { summary } = overview;
    console.log(`Zest Dev Dashboard running at ${instance.url}`);
    if (resolved.configLoaded) console.log(`Using config: ${resolved.configPath}`);
    const routineSummary = summary.activeRoutineCount > 0
      ? `, ${summary.activeRoutineCount} active routines`
      : '';
    console.log(
      `Scanned ${summary.projectCount} projects (${summary.activeTaskCount} active tasks${routineSummary}, ${summary.archivedTaskCount} archived).`
    );
    if (options.open) openBrowser(instance.url);
  });

for (const [name, action, description] of [
  ['start', startDashboardDaemon, 'Start the dashboard in the background'],
  ['restart', restartDashboardDaemon, 'Restart the background dashboard'],
  ['install', installDashboardService, 'Install and start a login service (launchd or systemd --user)']
]) {
  const command = bindOptions(dashboard.command(`${name} [roots...]`).description(description));
  if (name !== 'install') command.option('--open', 'Open the dashboard in the default browser');
  command.action(async (roots, options) => {
    const result = await action(dashboardOptions(roots, options));
    console.log(`Zest Dev Dashboard running at ${result.url} (PID ${result.pid}, ${result.managedBy})`);
  });
}

dashboard.command('stop').allowExcessArguments(false)
  .description('Stop the managed dashboard')
  .action(async () => {
    await stopDashboardDaemon();
    console.log('Dashboard stopped.');
  });

dashboard.command('status').allowExcessArguments(false)
  .description('Check dashboard health and service status')
  .option('--json', 'Output dashboard status as JSON')
  .action(async options => {
    const status = await getDashboardStatus();
    if (options.json) {
      console.log(JSON.stringify(status, null, 2));
      return;
    }
    const health = status.healthy ? 'healthy' : 'unhealthy';
    console.log(status.running ? `Dashboard running at ${status.url} (PID ${status.pid}, ${health}, ${status.managedBy})` : 'Dashboard stopped.');
    console.log(`Service: ${status.serviceInstalled ? status.servicePath : 'not installed'}`);
    console.log(`Logs: ${status.logPath}`);
  });

dashboard.command('logs').allowExcessArguments(false)
  .description('Show the dashboard log')
  .option('-n, --lines <n>', 'Number of recent lines', '50')
  .option('-f, --follow', 'Stream new lines until interrupted')
  .action(async options => {
    const text = await readDashboardLogs(options);
    if (text) process.stdout.write(text);
  });

dashboard.command('uninstall').allowExcessArguments(false)
  .description('Stop and remove the dashboard login service')
  .action(async () => {
    await uninstallDashboardService();
    console.log('Dashboard service uninstalled.');
  });

program.enablePositionalOptions().parseAsync().catch(error => {
  console.error('Error:', error.message);
  process.exitCode = 1;
});
