--[[ Framework bridge, made by DevRelay's Framework bridge addon.
     Works with Qbox (qbx_core), ESX (es_extended), QBCore (qb-core) and ox_inventory / ox_lib.
     Call Bridge.* instead of framework functions, so this resource runs on any of them. ]]

Bridge = Bridge or {}

local function running(name)
    local state = GetResourceState(name)
    return state == 'started' or state == 'starting'
end

if running('qbx_core') then
    Bridge.framework = 'qbx'
elseif running('es_extended') then
    Bridge.framework = 'esx'
elseif running('qb-core') then
    Bridge.framework = 'qb'
else
    Bridge.framework = 'standalone'
end

Bridge.inventory = running('ox_inventory') and 'ox' or Bridge.framework
Bridge.oxLib = running('ox_lib')

if Bridge.framework == 'esx' then
    ESX = exports.es_extended:getSharedObject()
elseif Bridge.framework == 'qb' then
    QBCore = exports['qb-core']:GetCoreObject()
end

--- The same job shape on every framework: { name, label, grade, gradeLabel, onDuty }
function Bridge.NormalizeJob(job)
    if not job then return nil end
    local grade = job.grade
    if type(grade) == 'table' then
        return { name = job.name, label = job.label, grade = grade.level or 0, gradeLabel = grade.name, onDuty = job.onduty ~= false }
    end
    return { name = job.name, label = job.label, grade = grade or 0, gradeLabel = job.grade_label or job.grade_name, onDuty = job.onDuty ~= false }
end
