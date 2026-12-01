// This deployment permits only this pipeline and physical satellite.
export const VOICE_PIPELINE_ID='01k83p3rkq5rdbkvyz1shjze0v';
export const VOICE_SATELLITE_ID='assist_satellite.home_assistant_voice_09ae15_assist_segedallomas';
export function voiceScopeMatches(pipeline,satellite){return pipeline===VOICE_PIPELINE_ID&&satellite===VOICE_SATELLITE_ID;}
export function verifiedVoiceRun(events){
    if(!Array.isArray(events))return false;
    const starts=events.filter(e=>e?.type==='run-start');
    return starts.length===1&&voiceScopeMatches(starts[0].data?.pipeline,starts[0].data?.satellite_id);
}
