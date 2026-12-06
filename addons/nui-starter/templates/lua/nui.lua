--[[ NUI, made by DevRelay's NUI starter addon.
     /__RESOURCE__:ui opens and closes the page. Other resources can use
     exports['__RESOURCE__']:OpenUI() and exports['__RESOURCE__']:CloseUI(). ]]

local visible = false

local function setVisible(show)
    visible = show
    SetNuiFocus(show, show)
    SendNUIMessage({ action = 'setVisible', data = show })
end

RegisterCommand('__RESOURCE__:ui', function()
    setVisible(not visible)
end, false)

-- The page calls fetchNui('hideFrame') when it closes (Close button or Escape).
RegisterNUICallback('hideFrame', function(_, cb)
    setVisible(false)
    cb({})
end)

-- An example callback: the page calls fetchNui('getClientData') and gets this table back.
RegisterNUICallback('getClientData', function(_, cb)
    local coords = GetEntityCoords(PlayerPedId())
    cb({ x = coords.x, y = coords.y, z = coords.z })
end)

exports('OpenUI', function() setVisible(true) end)
exports('CloseUI', function() setVisible(false) end)

-- Give the mouse back if the resource stops while the page is open.
AddEventHandler('onResourceStop', function(name)
    if name == GetCurrentResourceName() and visible then SetNuiFocus(false, false) end
end)
