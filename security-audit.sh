#!/bin/bash
# =============================================================================
# macOS Security Audit & Cleanup Script
# Run with: bash security-audit.sh
# =============================================================================

set -euo pipefail

RED='\033[0;31m'
YELLOW='\033[1;33m'
GREEN='\033[0;32m'
NC='\033[0m'

REPORT="$HOME/security-audit-$(date +%Y%m%d-%H%M%S).log"
WARNINGS=0
CRITICALS=0

log() { echo -e "$1" | tee -a "$REPORT"; }
header() { log "\n${YELLOW}═══════════════════════════════════════════════════════${NC}"; log "${YELLOW}  $1${NC}"; log "${YELLOW}═══════════════════════════════════════════════════════${NC}"; }
warn() { log "  ${YELLOW}⚠ $1${NC}"; WARNINGS=$((WARNINGS + 1)); }
crit() { log "  ${RED}✗ $1${NC}"; CRITICALS=$((CRITICALS + 1)); }
ok() { log "  ${GREEN}✓ $1${NC}"; }

log "Security Audit Started: $(date)"
log "Report: $REPORT"

# ─────────────────────────────────────────────────────────────
header "1. SUSPICIOUS RUNNING PROCESSES"
# ─────────────────────────────────────────────────────────────
SUSPICIOUS_PROCS=$(ps aux | grep -iE "(nc -e|netcat|/dev/tcp|reverse.?shell|cryptominer|xmrig|miner|backdoor|meterpreter|payload|dropper)" | grep -v grep || true)
if [ -n "$SUSPICIOUS_PROCS" ]; then
    crit "Suspicious processes found:"
    log "$SUSPICIOUS_PROCS"
else
    ok "No obviously suspicious process names"
fi

# Check for node processes running unknown scripts
UNKNOWN_NODE=$(ps aux | grep "node" | grep -v grep | grep -vE "(next|react|vite|esbuild|pnpm|npm|yarn|node_modules|typescript|jest-worker|Cursor|OpenCode|SonarLint|openclaw)" || true)
if [ -n "$UNKNOWN_NODE" ]; then
    warn "Unrecognized node processes:"
    log "$UNKNOWN_NODE"
else
    ok "Node processes appear legitimate"
fi

# ─────────────────────────────────────────────────────────────
header "2. PERSISTENCE MECHANISMS"
# ─────────────────────────────────────────────────────────────

# Launch Agents
log "\n  User LaunchAgents:"
LAUNCH_AGENTS=$(ls ~/Library/LaunchAgents/ 2>/dev/null || true)
if [ -n "$LAUNCH_AGENTS" ]; then
    for f in $LAUNCH_AGENTS; do
        log "    - $f"
        if grep -qiE "(curl|wget|python.*-c|node.*-e|http|fetch|exec|reverse|shell)" ~/Library/LaunchAgents/$f 2>/dev/null; then
            crit "SUSPICIOUS LaunchAgent: $f"
            cat ~/Library/LaunchAgents/$f >> "$REPORT"
        fi
    done
else
    ok "No user LaunchAgents"
fi

log "\n  Global LaunchAgents:"
GLOBAL_LA=$(ls /Library/LaunchAgents/ 2>/dev/null || true)
if [ -n "$GLOBAL_LA" ]; then
    for f in $GLOBAL_LA; do
        log "    - $f"
    done
else
    ok "No global LaunchAgents"
fi

log "\n  LaunchDaemons:"
GLOBAL_LD=$(ls /Library/LaunchDaemons/ 2>/dev/null || true)
if [ -n "$GLOBAL_LD" ]; then
    for f in $GLOBAL_LD; do
        log "    - $f"
        if grep -qiE "(curl|wget|python.*-c|node.*-e|http|fetch|exec)" /Library/LaunchDaemons/$f 2>/dev/null; then
            crit "SUSPICIOUS LaunchDaemon: $f"
        fi
    done
else
    ok "No global LaunchDaemons"
fi

# Cron jobs
log "\n  Cron Jobs:"
CRONTAB=$(crontab -l 2>/dev/null || true)
if [ -n "$CRONTAB" ]; then
    log "$CRONTAB"
    if echo "$CRONTAB" | grep -qiE "(curl|wget|http|fetch|python.*-c|node.*-e|reverse)"; then
        crit "Suspicious cron jobs detected!"
    fi
else
    ok "No user crontab"
fi

# ─────────────────────────────────────────────────────────────
header "3. SHELL PROFILE TAMPERING"
# ─────────────────────────────────────────────────────────────
for PROFILE in ~/.bashrc ~/.bash_profile ~/.zshrc ~/.zprofile ~/.profile ~/.config/fish/config.fish; do
    if [ -f "$PROFILE" ]; then
        SUSPICIOUS=$(grep -iE "(curl|wget|eval|base64.*decode|/dev/tcp|python.*-c|node.*-e|http[s]?://|fetch\(|exec\(|child_process|axios|request\()" "$PROFILE" 2>/dev/null || true)
        if [ -n "$SUSPICIOUS" ]; then
            crit "SUSPICIOUS content in $PROFILE:"
            log "$SUSPICIOUS"
        else
            ok "$PROFILE appears clean"
        fi
    fi
done

# ─────────────────────────────────────────────────────────────
header "4. SSH KEYS & CONFIG"
# ─────────────────────────────────────────────────────────────
if [ -d ~/.ssh ]; then
    log "  SSH directory exists"
    find ~/.ssh -type f -name "*.pub" -o -name "id_*" -o -name "authorized_keys" -o -name "known_hosts" -o -name "config" 2>/dev/null | while read f; do
        log "    - $f"
    done
    
    # Check authorized_keys for unknown keys
    if [ -f ~/.ssh/authorized_keys ]; then
        KEY_COUNT=$(wc -l < ~/.ssh/authorized_keys)
        warn "$KEY_COUNT keys in authorized_keys — verify each:"
        cat ~/.ssh/authorized_keys >> "$REPORT"
    fi
    
    # Check SSH config for suspicious entries
    if [ -f ~/.ssh/config ]; then
        if grep -qiE "(ProxyCommand|LocalForward|RemoteForward|DynamicForward).*(curl|wget|http|nc |ncat)" ~/.ssh/config 2>/dev/null; then
            crit "Suspicious SSH config forwarding detected!"
        else
            ok "SSH config appears normal"
        fi
    fi
else
    ok "No SSH directory"
fi

# ─────────────────────────────────────────────────────────────
header "5. GIT HOOKS (ALL PROJECTS)"
# ─────────────────────────────────────────────────────────────
log "  Checking for suspicious git hooks in home directory projects..."
find ~ -maxdepth 4 -path "*/.git/hooks/*" ! -name "*.sample" -type f 2>/dev/null | while read hook; do
    warn "Active git hook: $hook"
    if grep -qiE "(curl|wget|http|fetch|eval|exec|spawn|child_process|python.*-c|node.*-e)" "$hook" 2>/dev/null; then
        crit "MALICIOUS git hook: $hook"
        cat "$hook" >> "$REPORT"
    fi
done

# ─────────────────────────────────────────────────────────────
header "6. SUSPICIOUS NETWORK CONNECTIONS"
# ─────────────────────────────────────────────────────────────
log "  Established connections:"
lsof -iTCP -sTCP:ESTABLISHED -P -n 2>/dev/null | grep -v "127.0.0.1" | while read line; do
    log "    $line"
done

log "\n  Listening ports:"
lsof -iTCP -sTCP:LISTEN -P -n 2>/dev/null | while read line; do
    log "    $line"
done

# ─────────────────────────────────────────────────────────────
header "7. GLOBAL NPM/PIP/PACKAGES"
# ─────────────────────────────────────────────────────────────
log "  Global npm packages:"
npm list -g --depth=0 2>/dev/null | tee -a "$REPORT"

SUSPICIOUS_NPM=$(npm list -g --depth=0 2>/dev/null | grep -iE "(backdoor|reverse|shell|exploit|payload|meterpreter|crypto|miner)" || true)
if [ -n "$SUSPICIOUS_NPM" ]; then
    crit "Suspicious global npm packages:"
    log "$SUSPICIOUS_NPM"
fi

log "\n  Global pip packages:"
pip3 list --format=columns 2>/dev/null | tee -a "$REPORT" || true

# ─────────────────────────────────────────────────────────────
header "8. KERNEL EXTENSIONS (System Extensions)"
# ─────────────────────────────────────────────────────────────
log "  Installed system extensions:"
kextstat 2>/dev/null | grep -v "com.apple" | while read line; do
    warn "Third-party kext: $line"
done

# ─────────────────────────────────────────────────────────────
header "9. LOGIN ITEMS"
# ─────────────────────────────────────────────────────────────
log "  Current login items:"
osascript -e 'tell application "System Events" to get the name of every login item' 2>/dev/null | tee -a "$REPORT"

# ─────────────────────────────────────────────────────────────
header "10. BROWSER EXTENSIONS"
# ─────────────────────────────────────────────────────────────
log "  Chrome extensions:"
CHROME_EXT="$HOME/Library/Application Support/Google/Chrome/Default/Extensions"
if [ -d "$CHROME_EXT" ]; then
    ls "$CHROME_EXT" 2>/dev/null | while read ext; do
        log "    - $ext"
    done
else
    ok "No Chrome extensions directory found"
fi

log "\n  Safari extensions:"
SAFARI_EXT="$HOME/Library/Safari/Extensions"
if [ -d "$SAFARI_EXT" ]; then
    ls "$SAFARI_EXT" 2>/dev/null | while read ext; do
        log "    - $ext"
    done
else
    ok "No Safari extensions directory found"
fi

log "\n  Firefox extensions:"
FIREFOX_EXT="$HOME/Library/Application Support/Firefox/Profiles"
if [ -d "$FIREFOX_EXT" ]; then
    find "$FIREFOX_EXT" -name "extensions" -type d 2>/dev/null | while read extdir; do
        ls "$extdir" 2>/dev/null | while read ext; do
            log "    - $ext"
        done
    done
else
    ok "No Firefox profiles found"
fi

# ─────────────────────────────────────────────────────────────
header "11. SUSPICIOUS FILES IN COMMON LOCATIONS"
# ─────────────────────────────────────────────────────────────
log "  Searching for suspicious patterns in home directory..."
find ~ -maxdepth 3 -type f \( -name "*.sh" -o -name "*.py" -o -name "*.js" -o -name "*.node" \) -newer /var/log/system.log 2>/dev/null | while read f; do
    if grep -qiE "(curl.*\|.*bash|wget.*|python.*-c.*http|node.*-e.*http|reverse.?shell|meterpreter|payload|exec\(|child_process|spawn\()" "$f" 2>/dev/null; then
        crit "SUSPICIOUS file: $f"
        head -20 "$f" >> "$REPORT"
    fi
done

# Check /tmp for suspicious files
log "\n  Checking /tmp:"
find /tmp -type f -newer /var/log/system.log 2>/dev/null | while read f; do
    warn "Recent /tmp file: $f"
done

# ─────────────────────────────────────────────────────────────
header "12. KNOWN MALICIOUS URLS/DOMAINS IN FILES"
# ─────────────────────────────────────────────────────────────
log "  Searching for known malicious indicators..."
MALICIOUS_PATTERNS="(jsonkeeper|ngrok|burp|pastebin|discordapp.*webhooks|telegram.*bot|0x0\.requestcatcher|canarytokens)"
find ~ -maxdepth 4 -type f \( -name "*.js" -o -name "*.ts" -o -name "*.json" -o -name "*.env*" -o -name "*.config.*" -o -name "*.sh" -o -name "*.py" \) ! -path "*/node_modules/*" ! -path "*/.git/*" ! -path "*/.next/*" 2>/dev/null | while read f; do
    if grep -qiE "$MALICIOUS_PATTERNS" "$f" 2>/dev/null; then
        crit "Found malicious indicator in: $f"
        grep -inE "$MALICIOUS_PATTERNS" "$f" >> "$REPORT"
    fi
done

# ─────────────────────────────────────────────────────────────
header "13. HOSTS FILE"
# ─────────────────────────────────────────────────────────────
log "  /etc/hosts content:"
cat /etc/hosts | tee -a "$REPORT"

# ─────────────────────────────────────────────────────────────
header "14. SUDOERS / PRIVILEGE ESCALATION"
# ─────────────────────────────────────────────────────────────
log "  Checking sudoers..."
if [ -f /etc/sudoers ]; then
    sudo -l 2>/dev/null | tee -a "$REPORT" || log "  (requires sudo password)"
fi

# ─────────────────────────────────────────────────────────────
header "15. SYSTEM INTEGRITY"
# ─────────────────────────────────────────────────────────────
log "  SIP status:"
csrutil status 2>/dev/null | tee -a "$REPORT"

log "\n  FileVault status:"
fdesetup status 2>/dev/null | tee -a "$REPORT"

log "\n  Firewall status:"
/usr/libexec/ApplicationFirewall/socketfilterfw --getglobalstate 2>/dev/null | tee -a "$REPORT"

log "\n  Remote Login (SSH):"
systemsetup -getremotelogin 2>/dev/null | tee -a "$REPORT" || log "  (requires admin)"

# ─────────────────────────────────────────────────────────────
header "AUDIT COMPLETE"
# ─────────────────────────────────────────────────────────────
log ""
log "${RED}  Critical findings: $CRITICALS${NC}"
log "${YELLOW}  Warnings: $WARNINGS${NC}"
log ""
log "  Full report saved to: $REPORT"
log ""
if [ "$CRITICALS" -gt 0 ]; then
    log "${RED}  ⚠  CRITICAL ISSUES FOUND — review report immediately${NC}"
    log "${RED}  Consider reformatting this machine if you can't verify findings${NC}"
else
    log "${GREEN}  No critical issues found by automated checks${NC}"
    log "${YELLOW}  Note: This script cannot detect all compromise methods${NC}"
fi
