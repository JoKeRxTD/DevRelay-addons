--[[ Framework bridge: server functions. See bridge/init.lua. ]]

local fw = Bridge.framework

--- The framework's player object for a server id, or nil.
function Bridge.GetPlayer(src)
    if fw == 'qbx' then return exports.qbx_core:GetPlayer(src) end
    if fw == 'esx' then return ESX.GetPlayerFromId(src) end
    if fw == 'qb' then return QBCore.Functions.GetPlayer(src) end
    return nil
end

--- The character id (citizenid on Qbox / QBCore, identifier on ESX), or the license when standalone.
function Bridge.GetIdentifier(src)
    if fw == 'standalone' then return GetPlayerIdentifierByType(src, 'license') end
    local player = Bridge.GetPlayer(src)
    if not player then return nil end
    if fw == 'esx' then return player.identifier end
    return player.PlayerData.citizenid
end

--- The player's character name.
function Bridge.GetName(src)
    local player = Bridge.GetPlayer(src)
    if not player then return GetPlayerName(src) end
    if fw == 'esx' then return player.getName() end
    local info = player.PlayerData.charinfo
    return info and (info.firstname .. ' ' .. info.lastname) or GetPlayerName(src)
end

--- { name, label, grade, gradeLabel, onDuty } or nil.
function Bridge.GetJob(src)
    local player = Bridge.GetPlayer(src)
    if not player then return nil end
    if fw == 'esx' then return Bridge.NormalizeJob(player.job) end
    return Bridge.NormalizeJob(player.PlayerData.job)
end

--- account: 'cash' or 'bank'.
local function esxAccount(account)
    return account == 'cash' and 'money' or account
end

function Bridge.GetMoney(src, account)
    local player = Bridge.GetPlayer(src)
    if not player then return 0 end
    if fw == 'esx' then
        local acc = player.getAccount(esxAccount(account))
        return acc and acc.money or 0
    end
    return player.PlayerData.money[account] or 0
end

function Bridge.AddMoney(src, account, amount, reason)
    local player = Bridge.GetPlayer(src)
    if not player or amount <= 0 then return false end
    if fw == 'esx' then
        player.addAccountMoney(esxAccount(account), amount, reason)
        return true
    end
    return player.Functions.AddMoney(account, amount, reason) ~= false
end

--- Removes money only when the player has enough. Returns true when it was taken.
function Bridge.RemoveMoney(src, account, amount, reason)
    local player = Bridge.GetPlayer(src)
    if not player or amount <= 0 or Bridge.GetMoney(src, account) < amount then return false end
    if fw == 'esx' then
        player.removeAccountMoney(esxAccount(account), amount, reason)
        return true
    end
    return player.Functions.RemoveMoney(account, amount, reason) ~= false
end

function Bridge.AddItem(src, item, count, metadata)
    count = count or 1
    if Bridge.inventory == 'ox' then return exports.ox_inventory:AddItem(src, item, count, metadata) end
    local player = Bridge.GetPlayer(src)
    if not player then return false end
    if fw == 'esx' then
        if not player.canCarryItem(item, count) then return false end
        player.addInventoryItem(item, count)
        return true
    end
    return player.Functions.AddItem(item, count, false, metadata)
end

function Bridge.RemoveItem(src, item, count, metadata)
    count = count or 1
    if Bridge.inventory == 'ox' then return exports.ox_inventory:RemoveItem(src, item, count, metadata) end
    if Bridge.GetItemCount(src, item) < count then return false end
    local player = Bridge.GetPlayer(src)
    if fw == 'esx' then
        player.removeInventoryItem(item, count)
        return true
    end
    return player.Functions.RemoveItem(item, count)
end

function Bridge.GetItemCount(src, item)
    if Bridge.inventory == 'ox' then return exports.ox_inventory:Search(src, 'count', item) or 0 end
    local player = Bridge.GetPlayer(src)
    if not player then return 0 end
    if fw == 'esx' then
        local it = player.getInventoryItem(item)
        return it and it.count or 0
    end
    local it = player.Functions.GetItemByName(item)
    return it and it.amount or 0
end

--- kind: 'success', 'error' or 'inform'.
function Bridge.Notify(src, message, kind)
    if Bridge.oxLib then
        TriggerClientEvent('ox_lib:notify', src, { description = message, type = kind or 'inform' })
    elseif fw == 'esx' then
        TriggerClientEvent('esx:showNotification', src, message, kind)
    elseif fw == 'qb' or fw == 'qbx' then
        TriggerClientEvent('QBCore:Notify', src, message, kind == 'inform' and 'primary' or kind)
    else
        TriggerClientEvent('chat:addMessage', src, { args = { message } })
    end
end
