#==============================================================================
# ** MapEditor_Net
#------------------------------------------------------------------------------
#  Lida com a sincronização de mapas editados em tempo real.
#------------------------------------------------------------------------------
#  Autor: Valentine
#==============================================================================

module Handle_Data
  alias vxaos_map_editor_handle_game handle_messages_game
  def handle_messages_game(header, buffer)
    case header
    when Enums::Packet::MAP_EDITOR_BEGIN
      handle_map_editor_begin(buffer)
      return
    when Enums::Packet::MAP_EDITOR_CHUNK
      handle_map_editor_chunk(buffer)
      return
    when Enums::Packet::MAP_EDITOR_END
      handle_map_editor_end(buffer)
      return
    when Enums::Packet::MAP_EDITOR_CREATE
      handle_map_editor_create(buffer)
      return
    when Enums::Packet::MAP_EDITOR_RESIZE
      handle_map_editor_resize(buffer)
      return
    end
    vxaos_map_editor_handle_game(header, buffer)
  end

  def handle_map_editor_begin(buffer)
    map_id = buffer.read_short
    w = buffer.read_short
    h = buffer.read_short
    props = {
      name: buffer.read_string.force_encoding('UTF-8'),
      note: buffer.read_string.force_encoding('UTF-8'),
      pvp: buffer.read_boolean,
      bgm: buffer.read_string.force_encoding('UTF-8')
    }
    # Atualiza o mapa atual se necessário
    if $game_map.map_id == map_id
      $game_map.editor_props = props
    end
  end

  def handle_map_editor_chunk(buffer)
    map_id = buffer.read_short
    return if $game_map.map_id != map_id
    kind = buffer.read_byte
    count = buffer.read_byte
    case kind
    when 1 # base zeros
      count.times do
        mx = buffer.read_short
        my = buffer.read_short
        mz = buffer.read_byte
        $game_map.editor_base_zeros << [mx, my, mz] if $game_map.respond_to?(:editor_base_zeros=)
      end
    when 2 # tiles
      count.times do
        mx = buffer.read_short
        my = buffer.read_short
        layer = buffer.read_byte
        sheet = buffer.read_string.force_encoding('UTF-8')
        local_id = buffer.read_short
        if $game_map.respond_to?(:editor_tiles=)
          $game_map.editor_tiles[[mx, my, layer]] = { sheet: sheet, local_id: local_id }
        end
      end
    when 3 # attributes
      count.times do
        mx = buffer.read_short
        my = buffer.read_short
        t = buffer.read_string.to_sym
        attr = { type: t }
        case t
        when :warp
          attr[:map_id] = buffer.read_short
          attr[:x] = buffer.read_short
          attr[:y] = buffer.read_short
        when :damage, :heal
          attr[:value] = buffer.read_int
        when :shop
          attr[:shop_id] = buffer.read_int
        when :notice
          attr[:text] = buffer.read_string.force_encoding('UTF-8')
        when :item
          attr[:kind] = buffer.read_string.to_sym
          attr[:item_id] = buffer.read_short
          attr[:amount] = buffer.read_short
          attr[:respawn] = buffer.read_short
        when :dir_block
          mask = buffer.read_byte
          attr[:dirs] = { 8 => (mask & 1) != 0, 2 => (mask & 2) != 0, 4 => (mask & 4) != 0, 6 => (mask & 8) != 0 }
        end
        if $game_map.respond_to?(:editor_attributes=)
          $game_map.editor_attributes[[mx, my]] = attr
        end
      end
    when 4 # spawns
      count.times do
        sx = buffer.read_short
        sy = buffer.read_short
        enemy_id = buffer.read_short
        respawn = buffer.read_short
        char_name = buffer.read_string.force_encoding('UTF-8')
        char_index = buffer.read_byte
        if $game_map.respond_to?(:editor_spawns=)
          $game_map.editor_spawns[[sx, sy]] = {
            enemy_id: enemy_id,
            respawn: respawn,
            char_name: char_name,
            char_index: char_index
          }
        end
      end
    end
  end

  def handle_map_editor_end(buffer)
    map_id = buffer.read_short
    return if $game_map.map_id != map_id
    # O servidor já processou os dados, cliente apenas atualiza visualmente
  end

  def handle_map_editor_create(buffer)
    w = [[buffer.read_short, 17].max, 250].min
    h = [[buffer.read_short, 13].max, 250].min
    $window_alert = $window_alert || $windows[:alert]
    $window_alert.show(Vocab::MapCreated ? "Mapa criado (#{w}x#{h})" : "Novo mapa criado")
  end

  def handle_map_editor_resize(buffer)
    map_id = buffer.read_short
    w = [[buffer.read_short, 17].max, 250].min
    h = [[buffer.read_short, 13].max, 250].min
    return if $game_map.map_id != map_id
    $window_alert = $window_alert || $windows[:alert]
    $window_alert.show(Vocab::MapResized ? "Mapa redimensionado (#{w}x#{h})" : "Mapa redimensionado")
  end
end