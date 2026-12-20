export const SYSTEM_LAUNCH_DAEMON_DIR = "/Library/LaunchDaemons";

export const systemLaunchDaemonShellProbe = `o_system_launchd_conflict=""
o_system_launchd_detail=""
o_system_launchd_target="system/$o_system_launchd_label"
o_system_launchd_dir="${SYSTEM_LAUNCH_DAEMON_DIR}"
o_query_system_launchd() {
  o_system_launchd_probe=$(launchctl print "$o_system_launchd_target" 2>&1)
  o_system_launchd_probe_status=$?
  if [ "$o_system_launchd_probe_status" -eq 0 ]; then
    o_system_launchd_conflict="$o_system_launchd_target"
    o_system_launchd_detail="loaded system LaunchDaemon $o_system_launchd_target"
  elif [ "$o_system_launchd_probe_status" -eq 126 ] || [ "$o_system_launchd_probe_status" -eq 127 ] || [ "$o_system_launchd_probe_status" -gt 128 ] ||
       ! printf '%s' "$o_system_launchd_probe" | /usr/bin/grep -Eiq 'could not find service|no such process|not found'; then
    o_system_launchd_conflict="$o_system_launchd_target"
    o_system_launchd_detail="could not verify $o_system_launchd_target (exit $o_system_launchd_probe_status): $o_system_launchd_probe"
  fi
}
o_query_system_launchd
if [ -z "$o_system_launchd_conflict" ]; then
  if [ ! -e "$o_system_launchd_dir" ]; then
    :
  elif [ ! -r "$o_system_launchd_dir" ] || [ ! -x "$o_system_launchd_dir" ]; then
    o_system_launchd_conflict="$o_system_launchd_dir"
    o_system_launchd_detail="could not inspect $o_system_launchd_dir"
  else
    o_system_launchd_entries=""
    if o_system_launchd_entries=$(/usr/bin/mktemp "\${TMPDIR:-/tmp}/o-launchd-scan.XXXXXX" 2>&1); then
      if /usr/bin/find "$o_system_launchd_dir" -mindepth 1 -maxdepth 1 -name '*.plist' -print0 >"$o_system_launchd_entries"; then
        while IFS= read -r -d '' o_system_launchd_plist; do
          if [ ! -r "$o_system_launchd_plist" ]; then
            continue
          fi
          if [ ! -f "$o_system_launchd_plist" ]; then
            o_system_launchd_conflict="$o_system_launchd_plist"
            o_system_launchd_detail="not a regular system LaunchDaemon plist: $o_system_launchd_plist"
            break
          fi
          if o_system_launchd_plist_label=$(/usr/bin/plutil -extract Label raw -expect string -n -o - -- "$o_system_launchd_plist" 2>&1; o_system_launchd_parse_status=$?; printf '.'; exit "$o_system_launchd_parse_status"); then
            o_system_launchd_plist_label=\${o_system_launchd_plist_label%.}
            if [ "$o_system_launchd_plist_label" != "$o_system_launchd_label" ]; then
              continue
            fi
            o_system_launchd_conflict="$o_system_launchd_plist"
            o_system_launchd_detail="installed same-label system LaunchDaemon plist $o_system_launchd_plist"
            break
          elif [ "$?" -eq 1 ] && /usr/bin/plutil -lint -- "$o_system_launchd_plist" >/dev/null 2>&1; then
            continue
          else
            o_system_launchd_snapshot=$(/usr/bin/mktemp "\${TMPDIR:-/tmp}/o-launchd-plist.XXXXXX")
            if [ -n "$o_system_launchd_snapshot" ]; then
              /usr/bin/perl -e '
use strict;
use Fcntl qw(O_RDONLY O_NONBLOCK);
use Errno qw(EACCES EPERM ENOENT ENOTDIR);
sub read_failed {
  my $code = 0 + $!;
  exit(($code == EACCES || $code == EPERM) ? 77 :
       ($code == ENOENT || $code == ENOTDIR) ? 66 : 74);
}
$SIG{ALRM} = sub { exit 74; };
alarm 5;
sysopen(my $file, $ARGV[0], O_RDONLY | O_NONBLOCK) or read_failed();
-f $file or exit 74;
binmode $file;
binmode STDOUT;
my $total = 0;
while (1) {
  my $count = sysread($file, my $bytes, 65536);
  defined($count) or read_failed();
  last if !$count;
  $total += $count;
  $total <= 1048576 or exit 75;
  print STDOUT $bytes or exit 74;
}
close($file) or read_failed();
close(STDOUT) or exit 74;
' "$o_system_launchd_plist" >"$o_system_launchd_snapshot" 2>/dev/null
              o_system_launchd_read_status=$?
              if [ "$o_system_launchd_read_status" -eq 77 ] || [ "$o_system_launchd_read_status" -eq 66 ]; then
                /bin/rm -f "$o_system_launchd_snapshot"
                continue
              elif [ "$o_system_launchd_read_status" -eq 0 ]; then
                if o_system_launchd_plist_label=$(/usr/bin/plutil -extract Label raw -expect string -n -o - -- - <"$o_system_launchd_snapshot" 2>/dev/null; o_system_launchd_parse_status=$?; printf '.'; exit "$o_system_launchd_parse_status"); then
                  o_system_launchd_plist_label=\${o_system_launchd_plist_label%.}
                  /bin/rm -f "$o_system_launchd_snapshot"
                  if [ "$o_system_launchd_plist_label" != "$o_system_launchd_label" ]; then
                    continue
                  fi
                  o_system_launchd_conflict="$o_system_launchd_plist"
                  o_system_launchd_detail="installed same-label system LaunchDaemon plist $o_system_launchd_plist"
                  break
                elif [ "$?" -eq 1 ] && /usr/bin/plutil -lint -- - <"$o_system_launchd_snapshot" >/dev/null 2>&1; then
                  /bin/rm -f "$o_system_launchd_snapshot"
                  continue
                fi
              fi
              /bin/rm -f "$o_system_launchd_snapshot"
            fi
            o_system_launchd_conflict="$o_system_launchd_plist"
            o_system_launchd_detail="could not inspect system LaunchDaemon plist $o_system_launchd_plist: $o_system_launchd_plist_label"
            break
          fi
        done <"$o_system_launchd_entries"
      else
        o_system_launchd_conflict="$o_system_launchd_dir"
        o_system_launchd_detail="could not enumerate $o_system_launchd_dir"
      fi
      /bin/rm -f "$o_system_launchd_entries"
    else
      o_system_launchd_conflict="$o_system_launchd_dir"
      o_system_launchd_detail="could not create a secure system LaunchDaemon scan snapshot: $o_system_launchd_entries"
    fi
  fi
fi
`;
