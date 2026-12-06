#==============================================================================
# ** Map_Editor_Server (Etapa 4 & 5 — Servidor Binário em Lotes)
#------------------------------------------------------------------------------
#  Persiste mapas editados/novos em Data/MapsXXX.rvdata2, sincroniza ao vivo
#  com todos os jogadores no mapa e executa atributos e spawns em tempo real.
#==============================================================================

module Enums
  module Packet
    const_set(:MAP_EDITOR_BEGIN,  240) unless const_defined?(:MAP_EDITOR_BEGIN)
    const_set(:MAP_EDITOR_CHUNK,  241) unless const_defined?(:MAP_EDITOR_CHUNK)
    const_set(:MAP_EDITOR_END,    242) unless const_defined?(:MAP_EDITOR_END)
    const_set(:MAP_EDITOR_CREATE, 243) unless const_defined?(:MAP_EDITOR_CREATE)
    const_set(:MAP_EDITOR_RESIZE, 244) unless const_defined?(:MAP_EDITOR_RESIZE)
  end
end

module Send_Data
  def build_map_editor_packets(map)
    mid = map.instance_variable_get(:@id)
    props = map.editor_props || {}
    packets = []

    b = Buffer_Writer.new
    b.write_byte(Enums::Packet::MAP_EDITOR_BEGIN)
    b.write_short(mid)
    b.write_short(map.width.to_i)
    b.write_short(map.height.to_i)
    b.write_string(props[:name].to_s)
    b.write_string(props[:note].to_s)
    b.write_boolean(props[:pvp] ? true : false)
    b.write_string(props[:bgm].to_s)
    packets << b.to_s

    map.editor_base_zeros.each_slice(20) do |slice|
      buf = Buffer_Writer.new
      buf.write_byte(Enums::Packet::MAP_EDITOR_CHUNK)
      buf.write_short(mid)
      buf.write_byte(1)
      buf.write_byte(slice.size)
      slice.each do |(mx, my, mz)|
        buf.write_short(mx)
        buf.write_short(my)
        buf.write_byte(mz)
      end
      packets << buf.to_s
    end

    map.editor_tiles.to_a.each_slice(12) do |slice|
      buf = Buffer_Writer.new
      buf.write_byte(Enums::Packet::MAP_EDITOR_CHUNK)
      buf.write_short(mid)
      buf.write_byte(2)
      buf.write_byte(slice.size)
      slice.each do |((mx, my, layer), entry)|
        buf.write_short(mx)
        buf.write_short(my)
        buf.write_byte(layer)
        buf.write_string(entry[:sheet].to_s)
        buf.write_short(entry[:local_id].to_i)
      end
      packets << buf.to_s
    end

    map.editor_attributes.to_a.each_slice(10) do |slice|
      buf = Buffer_Writer.new
      buf.write_byte(Enums::Packet::MAP_EDITOR_CHUNK)
      buf.write_short(mid)
      buf.write_byte(3)
      buf.write_byte(slice.size)
      slice.each do |((mx, my), attr)|
        buf.write_short(mx)
        buf.write_short(my)
        buf.write_string(attr[:type].to_s)
        case attr[:type]
        when :warp
          buf.write_short(attr[:map_id].to_i)
          buf.write_short(attr[:x].to_i)
          buf.write_short(attr[:y].to_i)
        when :damage, :heal
          buf.write_int(attr[:value].to_i)
        when :shop
          buf.write_int(attr[:shop_id].to_i)
        when :notice
          buf.write_string(attr[:text].to_s)
        when :item
          buf.write_string(attr[:kind].to_s)
          buf.write_short(attr[:item_id].to_i)
          buf.write_short(attr[:amount].to_i)
          buf.write_short(attr[:respawn].to_i)
        when :dir_block
          dirs = attr[:dirs] || {}
          mask = (dirs[8] ? 1 : 0) | (dirs[2] ? 2 : 0) | (dirs[4] ? 4 : 0) | (dirs[6] ? 8 : 0)
          buf.write_byte(mask)
        end
      end
      packets << buf.to_s
    end

    map.editor_spawns.to_a.each_slice(10) do |slice|
      buf = Buffer_Writer.new
      buf.write_byte(Enums::Packet::MAP_EDITOR_CHUNK)
      buf.write_short(mid)
      buf.write_byte(4)
      buf.write_byte(slice.size)
      slice.each do |((sx, sy), sp)|
        buf.write_short(sx)
        buf.write_short(sy)
        buf.write_short(sp[:enemy_id].to_i)
        buf.write_short(sp[:respawn].to_i)
        buf.write_string(sp[:char_name].to_s)
        buf.write_byte(sp[:char_index].to_i)
      end
      packets << buf.to_s
    end

    fin = Buffer_Writer.new
    fin.write_byte(Enums::Packet::MAP_EDITOR_END)
    fin.write_short(mid)
    packets << fin.to_s
    packets
  end

  def send_map_editor_data(client, map_id)
    map = @maps[map_id]
    return unless map && map.has_editor_data?
    build_map_editor_packets(map).each { |pkt| client.send_data(pkt) }
  end

  def send_map_editor_data_to_map(map_id)
    map = @maps[map_id]
    return if !map || map.zero_players? || !map.has_editor_data?
    pkts = build_map_editor_packets(map)
    @clients.each do |c|
      next unless c&.in_game? && c.map_id == map_id
      pkts.each { |pkt| c.send_data(pkt) }
      send_map_events(c)
    end
  end

  def send_map_editor_create_all(new_id, w, h, name)
    b = Buffer_Writer.new
    b.write_byte(Enums::Packet::MAP_EDITOR_CREATE)
    b.write_short(new_id)
    b.write_short(w)
    b.write_short(h)
    b.write_string(name.to_s)
    pkt = b.to_s
    @clients.each { |c| c.send_data(pkt) if c&.in_game? }
  end

  def send_map_editor_resize_to_map(map_id, w, h)
    b = Buffer_Writer.new
    b.write_byte(Enums::Packet::MAP_EDITOR_RESIZE)
    b.write_short(map_id)
    b.write_short(w)
    b.write_short(h)
    send_data_to_map(map_id, b.to_s)
  end

  alias vxaos_map_editor_srv_send_use_actor send_use_actor
  def send_use_actor(client)
    vxaos_map_editor_srv_send_use_actor(client)
    send_map_editor_data(client, client.map_id)
  end
end

module Handle_Data
  alias vxaos_map_editor_srv_handle_game handle_messages_game
  def handle_messages_game(client, header, buffer)
    case header
    when Enums::Packet::MAP_EDITOR_BEGIN
      handle_map_editor_begin(client, buffer)
      return
    when Enums::Packet::MAP_EDITOR_CHUNK
      handle_map_editor_chunk(client, buffer)
      return
    when Enums::Packet::MAP_EDITOR_END
      handle_map_editor_end(client, buffer)
      return
    when Enums::Packet::MAP_EDITOR_CREATE
      handle_map_editor_create(client, buffer)
      return
    when Enums::Packet::MAP_EDITOR_RESIZE
      handle_map_editor_resize(client, buffer)
      return
    end
    vxaos_map_editor_srv_handle_game(client, header, buffer)
  end

  def handle_map_editor_begin(client, buffer)
    map_id = buffer.read_short
    w      = buffer.read_short
    h      = buffer.read_short
    props = {
      name: buffer.read_string.force_encoding('UTF-8'),
      note: buffer.read_string.force_encoding('UTF-8'),
      pvp:  buffer.read_boolean,
      bgm:  buffer.read_string.force_encoding('UTF-8')
    }
    return unless client.admin?
    client.instance_variable_set(:@srv_editor_stage, {
      map_id: map_id, width: w, height: h, base_zeros: [], tiles: {}, attrs: {}, spawns: {}, props: props
    })
  end

  def handle_map_editor_chunk(client, buffer)
    map_id = buffer.read_short
    return unless client.admin?
    st = client.instance_variable_get(:@srv_editor_stage)
    return unless st && st[:map_id] == map_id
    kind = buffer.read_byte
    count = buffer.read_byte
    count.times do
      case kind
      when 1
        st[:base_zeros] << [buffer.read_short, buffer.read_short, buffer.read_byte]
      when 2
        mx = buffer.read_short
        my = buffer.read_short
        layer = buffer.read_byte
        sheet = buffer.read_string.force_encoding('UTF-8')
        local_id = buffer.read_short
        st[:tiles][[mx, my, layer]] = { sheet: sheet, local_id: local_id }
      when 3
        mx = buffer.read_short
        my = buffer.read_short
        t = buffer.read_string.to_sym
        attr = { type: t }
        case t
        when :warp
          attr[:map_id] = buffer.read_short
          attr[:x]      = buffer.read_short
          attr[:y]      = buffer.read_short
        when :damage, :heal
          attr[:value] = buffer.read_int
        when :shop
          attr[:shop_id] = buffer.read_int
        when :notice
          attr[:text] = buffer.read_string.force_encoding('UTF-8')
        when :item
          attr[:kind]    = buffer.read_string.to_sym
          attr[:item_id] = buffer.read_short
          attr[:amount]  = buffer.read_short
          attr[:respawn] = buffer.read_short
        when :dir_block
          mask = buffer.read_byte
          attr[:dirs] = { 8 => (mask & 1) != 0, 2 => (mask & 2) != 0, 4 => (mask & 4) != 0, 6 => (mask & 8) != 0 }
        end
        st[:attrs][[mx, my]] = attr
      when 4
        sx = buffer.read_short
        sy = buffer.read_short
        st[:spawns][[sx, sy]] = {
          enemy_id:   buffer.read_short,
          respawn:    buffer.read_short,
          char_name:  buffer.read_string.force_encoding('UTF-8'),
          char_index: buffer.read_byte
        }
      end
    end
  end

  def handle_map_editor_end(client, buffer)
    map_id = buffer.read_short
    return unless client.admin?
    st = client.instance_variable_get(:@srv_editor_stage)
    client.instance_variable_set(:@srv_editor_stage, nil)
    return unless st && st[:map_id] == map_id
    map = @maps[map_id]
    return unless map
    if map.save_editor_payload(st)
      puts "[MapEditor] Mapa ##{map_id} salvo por #{client.name} (tiles: #{st[:tiles].size}, attrs: #{st[:attrs].size}, spawns: #{st[:spawns].size})".green
      send_map_editor_data_to_map(map_id)
      player_chat_message(client, "Mapa ##{map_id} salvo e sincronizado ao vivo!", Configs::SUCCESS_COLOR)
    end
  end

  def handle_map_editor_create(client, buffer)
    w = [[buffer.read_short, 17].max, 250].min
    h = [[buffer.read_short, 13].max, 250].min
    return unless client.admin?

    new_id = 1
    while @maps.key?(new_id) || File.exist?(sprintf('Data/Map%03d.rvdata2', new_id)) || File.exist?(sprintf('Data/Maps%03d.rvdata2', new_id))
      new_id += 1
    end
    return if new_id > 999

    map_name = sprintf('Mapa %03d', new_id)
    rpg_map = RPG::Map.new(w, h)
    rpg_map.tileset_id = 1
    rpg_map.display_name = map_name
    4.times do |z|
      h.times do |y|
        w.times do |x|
          rpg_map.data[x, y, z] = 0
        end
      end
    end

    infos_path = 'Data/MapInfos.rvdata2'
    infos = File.exist?(infos_path) ? (Marshal.load(File.binread(infos_path)) rescue {}) : {}
    info = RPG::MapInfo.new
    info.name = map_name
    info.order = new_id
    infos[new_id] = info
    File.binwrite(infos_path, Marshal.dump(infos))

    @maps[new_id] = Game_Map.new(new_id, rpg_map)
    @maps[new_id].save_editor_payload({
      base_zeros: [], tiles: {}, attrs: {}, spawns: {},
      props: { name: map_name, note: '', pvp: true, bgm: '' }
    })
    puts "[MapEditor] Novo Mapa ##{new_id} (#{w}x#{h}) criado em Data/Maps#{sprintf('%03d', new_id)}.rvdata2 por #{client.name}".green
    send_map_editor_create_all(new_id, w, h, map_name)
    client.transfer(new_id, w / 2, h / 2, 2)
    player_chat_message(client, "Novo Mapa ##{new_id} (#{w}x#{h}) criado! Você foi teleportado para ele.", Configs::SUCCESS_COLOR)
  end

  def handle_map_editor_resize(client, buffer)
    map_id = buffer.read_short
    w = [[buffer.read_short, 17].max, 250].min
    h = [[buffer.read_short, 13].max, 250].min
    return unless client.admin?
    map = @maps[map_id]
    return unless map
    if map.resize_server_map(w, h)
      @clients.each do |c|
        next unless c&.in_game? && c.map_id == map_id
        if c.x >= w || c.y >= h
          c.transfer(map_id, [[c.x, w - 1].min, 0].max, [[c.y, h - 1].min, 0].max, c.direction)
        end
      end
      send_map_editor_resize_to_map(map_id, w, h)
      send_map_editor_data_to_map(map_id)
      puts "[MapEditor] Mapa ##{map_id} redimensionado para #{w}x#{h} por #{client.name}".green
      player_chat_message(client, "Mapa ##{map_id} redimensionado para #{w}x#{h}!", Configs::SUCCESS_COLOR)
    end
  end

  alias vxaos_map_editor_srv_handle_request handle_request
  def handle_request(client, buffer)
    bytes = buffer.instance_variable_get(:@bytes)
    if bytes && bytes.size >= 3
      target_id = bytes[1, 2].pack('C*').unpack('s')[0]
      return if target_id < 0 || !@clients[target_id]
    end
    vxaos_map_editor_srv_handle_request(client, buffer)
  end
end

class Network
  include Send_Data, Handle_Data
end

class Game_Map
  attr_reader :width, :height, :editor_base_zeros, :editor_tiles, :editor_attributes, :editor_spawns, :editor_props

  alias vxaos_map_editor_srv_init initialize
  def initialize(id, map)
    @map_ref = map
    @editor_base_zeros = []
    @editor_tiles = {}
    @editor_attributes = {}
    @editor_spawns = {}
    @editor_props = {}
    @editor_item_timers = {}
    @has_editor_saved = false
    vxaos_map_editor_srv_init(id, map)
    load_editor_data
  end

  def has_editor_data?
    @has_editor_saved
  end

  def editor_file_path
    sprintf('Data/Maps%03d.rvdata2', @id)
  end

  def load_editor_data
    return unless File.exist?(editor_file_path)
    loaded = Marshal.load(File.binread(editor_file_path)) rescue nil
    if loaded.is_a?(Hash) && apply_editor_payload(loaded)
      puts "[MapEditor] Dados carregados: #{editor_file_path}".cyan
    end
  end

  def save_editor_payload(payload)
    return false unless apply_editor_payload(payload)
    to_save = payload.dup
    to_save[:width] = @width.to_i
    to_save[:height] = @height.to_i
    File.binwrite(editor_file_path, Marshal.dump(to_save))
    true
  end

  def apply_dimensions_only(new_w, new_h)
    new_w = new_w.to_i
    new_h = new_h.to_i
    return if new_w <= 0 || new_h <= 0 || (new_w == @width.to_i && new_h == @height.to_i)
    old_w = @width.to_i
    old_h = @height.to_i
    new_data = Table.new(new_w, new_h, 4)
    4.times do |z|
      [old_h, new_h].min.times do |y|
        [old_w, new_w].min.times do |x|
          new_data[x, y, z] = @data[x, y, z].to_i
        end
      end
    end
    @width = new_w
    @height = new_h
    @data = new_data
    if @map_ref
      @map_ref.width = new_w
      @map_ref.height = new_h
      @map_ref.data = new_data
    end
  end

  def resize_server_map(new_w, new_h)
    apply_dimensions_only(new_w, new_h)
    @editor_base_zeros.delete_if { |(x, y, _)| x >= new_w || y >= new_h }
    @editor_tiles.delete_if      { |(x, y, _), _| x >= new_w || y >= new_h }
    @editor_attributes.delete_if { |(x, y), _|    x >= new_w || y >= new_h }
    @editor_spawns.delete_if     { |(x, y), _|    x >= new_w || y >= new_h }
    save_editor_payload({
      base_zeros: @editor_base_zeros,
      tiles:      @editor_tiles,
      attrs:      @editor_attributes,
      spawns:     @editor_spawns,
      props:      @editor_props
    })
  end

  def apply_editor_payload(payload)
    apply_dimensions_only(payload[:width], payload[:height]) if payload[:width].to_i > 0 && payload[:height].to_i > 0
    @has_editor_saved  = true
    @editor_base_zeros = payload[:base_zeros] || []
    @editor_base_zeros.each { |(mx, my, mz)| @data[mx, my, mz] = 0 if mx < @width && my < @height }
    @editor_tiles      = payload[:tiles]  || {}
    @editor_attributes = payload[:attrs]  || {}
    @editor_spawns     = payload[:spawns] || {}
    @editor_props      = payload[:props]  || {}
    if @map_ref
      @map_ref.note = @editor_props[:note].to_s if @editor_props.key?(:note)
      @map_ref.display_name = @editor_props[:name].to_s if @editor_props.key?(:name)
    end
    @pvp = @editor_props[:pvp] if @editor_props.key?(:pvp)
    @editor_item_timers = {}
    rebuild_editor_spawns
    true
  end

  def rebuild_editor_spawns
    @events.keys.each { |eid| @events.delete(eid) if eid >= 10001 }
    idx = 0
    @editor_spawns.each do |(sx, sy), sp|
      enemy = $data_enemies ? $data_enemies[sp[:enemy_id]] : nil
      next unless enemy
      eid = 10001 + idx
      idx += 1
      ev = RPG::Event.new(sx, sy)
      ev.id = eid
      ev.name = enemy.name
      page = ev.pages[0]
      page.graphic.character_name = sp[:char_name].to_s
      page.graphic.character_index = sp[:char_index].to_i
      page.move_type = 1
      page.move_speed = 3
      page.move_frequency = 4
      page.priority_type = 1
      page.list = [
        RPG::EventCommand.new(108, 0, ["Enemy=#{sp[:enemy_id]}"]),
        RPG::EventCommand.new(408, 0, ['Frequency=4']),
        RPG::EventCommand.new(0, 0, [])
      ]
      ge = Game_Event.new(eid, ev, @id)
      ge.instance_variable_set(:@editor_respawn_sec, [sp[:respawn].to_i, 1].max)
      @events[eid] = ge
    end
  end

  def pvp_at?(x, y)
    return false unless @pvp
    attr = @editor_attributes[[x, y]]
    return false if attr && attr[:type] == :safe
    true
  end

  alias vxaos_map_editor_srv_passable? passable?
  def passable?(x, y, d)
    attr = @editor_attributes[[x, y]]
    if attr
      return false if attr[:type] == :block
      return false if attr[:type] == :dir_block && attr[:dirs] && attr[:dirs][d]
    end
    return true if tile_id(x, y, 1) == 0 && tile_id(x, y, 2) == 0 && (tile_id(x, y, 0) == 0 || @editor_tiles[[x, y, 0]])
    vxaos_map_editor_srv_passable?(x, y, d)
  end

  alias vxaos_map_editor_srv_update update
  def update
    vxaos_map_editor_srv_update
    update_editor_item_spawns
  end

  def update_editor_item_spawns
    return if @editor_attributes.empty?
    now = Time.now
    @editor_attributes.each do |(ix, iy), attr|
      next unless attr[:type] == :item
      has_drop = @drops.any? { |dr| dr.x == ix && dr.y == iy }
      resp = [attr[:respawn].to_i, 1].max
      if has_drop
        @editor_item_timers[[ix, iy]] = now + resp
      elsif !@editor_item_timers[[ix, iy]] || now >= @editor_item_timers[[ix, iy]]
        kind_num = case attr[:kind]
                   when :weapon then 2
                   when :armor  then 3
                   else 1
                   end
        add_drop(attr[:item_id].to_i, kind_num, [attr[:amount].to_i, 1].max, ix, iy)
        @editor_item_timers[[ix, iy]] = now + resp
      end
    end
  end
end

module Game_Data
  def load_maps
    puts('Carregando mapas...')
    mapinfos = load_data('MapInfos.rvdata2')
    mapinfos.each_key do |map_id|
      orig_file = sprintf('Map%03d.rvdata2', map_id)
      new_file  = sprintf('Maps%03d.rvdata2', map_id)
      if File.exist?("#{DATA_PATH}/#{orig_file}")
        map = load_data(orig_file)
      elsif File.exist?("#{DATA_PATH}/#{new_file}")
        loaded = load_data(new_file)
        next unless loaded.is_a?(Hash) && loaded[:width].to_i > 0 && loaded[:height].to_i > 0
        map = RPG::Map.new(loaded[:width].to_i, loaded[:height].to_i)
        map.tileset_id = 1
        puts "[MapEditor] Mapa novo carregado: #{DATA_PATH}/#{new_file}".cyan
      else
        next
      end
      @maps[map_id] = Game_Map.new(map_id, map)
      map.events.each do |event_id, event|
        next if event.name == 'notupdate' || event.name == 'notglobal'
        @maps[map_id].events[event_id] = Game_Event.new(event_id, event, map_id)
      end
      @maps[map_id].refresh_tile_events
    end
  end
end

class Network
  include Game_Data
end

module Game_Character
  alias vxaos_map_editor_srv_char_passable? passable?
  def passable?(x, y, d)
    map = $network.maps[@map_id]
    if map && !@through
      from_attr = map.editor_attributes[[x, y]]
      return false if from_attr && from_attr[:type] == :dir_block && from_attr[:dirs] && from_attr[:dirs][d]
    end
    vxaos_map_editor_srv_char_passable?(x, y, d)
  end
end

class Game_Client < EventMachine::Connection
  def change_map(map_id, x, y, direction)
    last_map_id = @map_id
    change_position(x, y, direction)
    $network.send_player_data(self, map_id)
    @map_id = map_id
    $network.send_remove_player(@id, last_map_id)
    $network.send_transfer_player(self)
    $network.send_map_editor_data(self, @map_id)
    $network.send_map_players(self)
    $network.send_map_loop_animations(self)
    $network.send_map_buff_paperdolls(self)
    $network.send_map_events(self)
    $network.send_map_drops(self)
    if DAY_NIGHT_ENABLED
      state = EXCLUDEMAPS.include?(@map_id) ? 2 : $network.current_daynight
      $network.send_daynight_system(self, state)
    end
    $network.maps[last_map_id].total_players -= 1
    $network.maps[@map_id].total_players += 1
    clear_target_players(Enums::Target::PLAYER, last_map_id)
    clear_target
    clear_request
  end

  alias vxaos_map_editor_srv_check_floor check_floor_effect
  def check_floor_effect
    vxaos_map_editor_srv_check_floor
    map = $network.maps[@map_id]
    return unless map
    attr = map.editor_attributes[[@x, @y]]
    return unless attr

    case attr[:type]
    when :warp
      transfer(attr[:map_id].to_i, attr[:x].to_i, attr[:y].to_i, @direction)
    when :damage
      dmg = attr[:value].to_i
      self.hp -= [dmg, max_floor_damage].min if dmg > 0
    when :heal
      val = attr[:value].to_i
      change_vitals(@hp + (val == 0 ? mhp : val), @mp + (val == 0 ? mmp : val))
    when :shop
      trigger_editor_shop(map, attr[:shop_id].to_i)
    when :bank
      if respond_to?(:open_bank) && !in_trade? && !in_shop? && !in_bank?
        @editor_ui_opened = true
        @editor_ui_time = Time.now
        open_bank
      end
    when :notice
      msg = attr[:text].to_s
      $network.player_chat_message(self, msg, Configs::ALERT_COLOR) unless msg.empty?
    end
  end

  def trigger_editor_shop(map, event_id)
    ev = map.events[event_id]
    return unless ev
    list = ev.instance_variable_get(:@list)
    return unless list
    idx = list.index { |cmd| cmd.code == 302 }
    return unless idx
    goods = [list[idx].parameters]
    i = idx
    while list[i + 1] && list[i + 1].code == 605
      i += 1
      goods << list[i].parameters
    end
    @editor_ui_opened = true
    @editor_ui_time = Time.now
    open_shop(goods, event_id, idx)
  end

  alias vxaos_map_editor_srv_close_bank close_bank
  def close_bank
    if @editor_ui_opened && in_bank?
      return if @editor_ui_time && (Time.now - @editor_ui_time) < 0.25
      @editor_ui_opened = false
      $network.send_close_window(self)
      @in_bank = false
      return
    end
    vxaos_map_editor_srv_close_bank
  end

  alias vxaos_map_editor_srv_close_shop close_shop
  def close_shop
    if @editor_ui_opened && in_shop?
      return if @editor_ui_time && (Time.now - @editor_ui_time) < 0.25
      @editor_ui_opened = false
      @shop_goods = nil
      $network.send_close_window(self)
      return
    end
    vxaos_map_editor_srv_close_shop
  end

  alias vxaos_map_editor_srv_item_apply item_apply
  def item_apply(attacker, item, animation_id, ani_index)
    if attacker.is_a?(Game_Client) && attacker != self && !item.for_friend?
      map = $network.maps[@map_id]
      return if map && (!map.pvp_at?(attacker.x, attacker.y) || !map.pvp_at?(@x, @y))
    end
    vxaos_map_editor_srv_item_apply(attacker, item, animation_id, ani_index)
  end
end

class Game_Event
  alias vxaos_map_editor_srv_ev_init initialize
  def initialize(id, event, map_id)
    @editor_spawn_x = event.x
    @editor_spawn_y = event.y
    vxaos_map_editor_srv_ev_init(id, event, map_id)
  end

  alias vxaos_map_editor_srv_ev_die die
  def die
    vxaos_map_editor_srv_ev_die
    @revive_time = Time.now + @editor_respawn_sec if @editor_respawn_sec
  end

  alias vxaos_map_editor_srv_ev_revive revive
  def revive
    vxaos_map_editor_srv_ev_revive
    if @editor_respawn_sec && @editor_spawn_x && @editor_spawn_y
      moveto(@editor_spawn_x, @editor_spawn_y)
    end
  end
end
