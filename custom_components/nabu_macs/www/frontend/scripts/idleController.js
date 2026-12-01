export function idleMood(elapsed,c){
    return elapsed>=c.idle_bored_seconds*1000?'bored':'idle';
}
