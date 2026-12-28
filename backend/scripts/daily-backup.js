import {spawnSync} from 'node:child_process'
import {mkdirSync,appendFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'

const home=join(homedir(),'ClutchKitchenBackups')
mkdirSync(home,{recursive:true,mode:0o700})
const log=message=>appendFileSync(join(home,'daily.log'),new Date().toISOString()+' '+message+'\n',{mode:0o600})
const args=['backend/scripts/backup.js']
const run=mode=>{
  const result=spawnSync(process.execPath,[...args,mode,'--key-stdin'],{input:key,encoding:'utf8',windowsHide:true})
  const summary=result.stdout?.split(/\r?\n/).find(line=>line.startsWith('Verified '))
  const ok=result.status===0 && !!summary
  const reason=result.stderr?.match(/Backup or recovery failed at [\w -]+/)?.[0]
  log(mode+' '+(ok?summary:'FAILED '+(reason||result.error?.code||result.status)))
  return ok
}
log('Started')
const {stdout:key,status}=spawnSync(join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),
  ['-NoProfile','-NonInteractive','-Command',`
    $ErrorActionPreference='Stop'
    Add-Type -AssemblyName System.Security
    $bytes=[IO.File]::ReadAllBytes("$HOME/.clutch-backup.dpapi")
    $key=[Security.Cryptography.ProtectedData]::Unprotect($bytes,$null,'CurrentUser')
    [Console]::OpenStandardOutput().Write($key,0,$key.Length)
  `],{windowsHide:true})
if(status!==0||key.length!==32){log('Windows key unavailable');process.exit(1)}
if(!process.env.CK_BACKUP_MIRROR){
  log('Missing CK_BACKUP_MIRROR')
  process.exitCode=1
}else if(!run('backup')||!run('verify'))process.exitCode=1
else log('Completed with verified mirror')
