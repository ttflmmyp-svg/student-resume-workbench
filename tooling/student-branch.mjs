import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const branches = new Map([
	["piaop867-crypto", "feat/experience-writing"],
	["xsy2222", "feat/resume-layout"],
	["pineapple-snow6", "feat/experience-library"],
	["kievy665-ops", "feat/workbench"],
]);

function git(...args) {
	return execFileSync("git", args, { encoding: "utf8" }).trim();
}

function checkBranch(account) {
	const branch = branches.get(account);
	if (!branch) throw new Error("Unknown course account: " + account);
	if (git("branch", "--show-current") !== branch) {
		throw new Error("Expected " + branch + " for " + account + ". Check git status before switching.");
	}
	return branch;
}

function run() {
	const [, , action, account] = process.argv;
	const key = "student.account";
	// --get returns status 1 for a missing key. Other Git errors must surface.
	let bound;
	try {
		bound = git("config", "--local", "--get", key);
	} catch (error) {
		if (error.status !== 1) throw error;
	}
	if (action === "setup") {
		if (bound && bound !== account) throw new Error("This clone is already bound to " + bound);
		const branch = checkBranch(account);
		const require = createRequire(import.meta.url);
		const cli = require.resolve("lefthook/bin/index.js");
		execFileSync(process.execPath, [cli, "install"], { stdio: "inherit" });
		git("config", "--local", key, account);
		console.log(account + " -> " + branch);
		return;
	}
	if (!["check", "push"].includes(action)) throw new Error("Use setup <GitHub login>, check or push.");
	if (!bound) return;
	const branch = checkBranch(bound);
	if (action !== "push") return;
	const ref = "refs/heads/" + branch;
	for (const line of readFileSync(0, "utf8").trim().split(/\r?\n/).filter(Boolean)) {
		const [source, next, target, previous] = line.split(/\s+/);
		if (source !== ref || target !== ref) throw new Error("Push only " + ref + " to the same branch.");
		if (!/^0+$/.test(previous)) git("merge-base", "--is-ancestor", previous, next);
	}
}

try {
	run();
} catch (error) {
	console.error(error.message);
	process.exitCode = 1;
}
