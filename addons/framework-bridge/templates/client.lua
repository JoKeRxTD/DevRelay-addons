--[[ Framework bridge: client functions. See bridge/init.lua. ]]

local fw = Bridge.framework

function Bridge.GetPlayerData()
    if fw == 'qbx' then return exports.qbx_core:GetPlayerData() end
    if fw == 'esx' then return ESX.GetPlayerData() end
    if fw == 'qb' then return QBCore.Functions.GetPlayerData() end
    return {}
end

--- { name, label, grade, gradeLabel, onDuty } or nil.
function Bridge.GetJob()
    local data = Bridge.GetPlayerData()
    return data and Bridge.NormalizeJob(data.job)
end

function Bridge.IsLoaded()
    if fw == 'esx' then return ESX.IsPlayerLoaded() end
    if fw == 'qb' or fw == 'qbx' then return LocalPlayer.state.isLoggedIn == true end
    return NetworkIsPlayerActive(PlayerId())
end

--- kind: 'success', 'error' or 'inform'.
function Bridge.Notify(message, kind)
    if Bridge.oxLib then
        TriggerEvent('ox_lib:notify', { description = message, type = kind or 'inform' })
    elseif fw == 'esx' then
        ESX.ShowNotification(message, kind)
    elseif fw == 'qbx' then
        exports.qbx_core:Notify(message, kind)
    elseif fw == 'qb' then
        QBCore.Functions.Notify(message, kind == 'inform' and 'primary' or kind)
    else
        BeginTextCommandThefeedPost('STRING')
        AddTextComponentSubstringPlayerName(message)
        EndTextCommandThefeedPostTicker(false, false)
    end
end

--- Runs fn when the character is loaded, and right away when it already is (after a restart).
function Bridge.OnPlayerLoaded(fn)
    if fw == 'esx' then
        RegisterNetEvent('esx:playerLoaded', function() fn() end)
    elseif fw == 'qb' or fw == 'qbx' then
        RegisterNetEvent('QBCore:Client:OnPlayerLoaded', function() fn() end)
    end
    CreateThread(function()
        if Bridge.IsLoaded() then fn() end
    end)
end

--- Runs fn(job) with the normalized job when the player's job changes.
function Bridge.OnJobUpdate(fn)
    if fw == 'esx' then
        RegisterNetEvent('esx:setJob', function(job) fn(Bridge.NormalizeJob(job)) end)
    elseif fw == 'qb' or fw == 'qbx' then
        RegisterNetEvent('QBCore:Client:OnJobUpdate', function(job) fn(Bridge.NormalizeJob(job)) end)
    end
end
