# encoding: UTF-8
#==============================================================================
# ** VXA-OS Complete Data & Asset Extractor
#------------------------------------------------------------------------------
# Converts all RPG Maker VX Ace .rvdata2 files (including Maps, binary Tables,
# Colors, Tones), VXA-OS Note-Tags, Configs, Quests, Vocab, Enums, Graphics,
# and Audio into modern typed JSON & web-ready asset directories.
#==============================================================================

require 'json'
require 'zlib'
require 'fileutils'

ROOT_DIR   = File.expand_path('../..', __dir__)
CLIENT_DIR = File.join(ROOT_DIR, 'Client')
SERVER_DIR = File.join(ROOT_DIR, 'Server')
DATA_DIR   = File.join(CLIENT_DIR, 'Data')
OUT_DATA   = File.join(ROOT_DIR, 'apps', 'client', 'public', 'data')
OUT_ASSETS = File.join(ROOT_DIR, 'apps', 'client', 'public', 'assets')

DATA_PATH = DATA_DIR
require File.join(SERVER_DIR, 'Data', 'rgss.rb')
require File.join(SERVER_DIR, 'Data', 'rpg.rb')

# Define RPG::Troop classes (unused by VXA-OS server, present in Client/Data/Troops.rvdata2)
unless defined?(RPG::Troop)
  class RPG::Troop
    attr_accessor :id, :name, :members, :pages
    class Member
      attr_accessor :enemy_id, :x, :y, :hidden
    end
    class Page
      attr_accessor :condition, :span, :list
      class Condition
        attr_accessor :turn_ending, :turn_valid, :enemy_valid, :actor_valid, :switch_valid,
                      :turn_a, :turn_b, :enemy_index, :enemy_hp, :actor_id, :actor_hp, :switch_id
      end
    end
  end
end

# Override Table._load to use signed 16-bit ('s*') so negative values (-1, negative
# coordinates in Animation::Frame#cell_data) are preserved accurately. For Tileset
# flags where bit 15 might be set, client does (flag & 0xFFFF).
class Table
  attr_reader :size, :xsize, :ysize, :zsize, :data

  def self._load(s)
    obj = Table.allocate
    size, xsize, ysize, zsize, _total, *data = s.unpack('LLLLLs*')
    obj.instance_variable_set(:@size, size)
    obj.instance_variable_set(:@xsize, xsize)
    obj.instance_variable_set(:@ysize, ysize)
    obj.instance_variable_set(:@zsize, zsize)
    obj.instance_variable_set(:@data, data)
    obj
  end
end

# Load VXA-OS shared Ruby modules
load File.join(CLIENT_DIR, 'Scripts', '[VS] Kernel.rb')
load File.join(CLIENT_DIR, 'Scripts', '[VS] Enums.rb')
load File.join(CLIENT_DIR, 'Scripts', '[VS] Configs.rb')
load File.join(CLIENT_DIR, 'Scripts', '[VS] Quests.rb')
load File.join(CLIENT_DIR, 'Scripts', '[RM] Vocab.rb')
load File.join(CLIENT_DIR, 'Scripts', '[VS] Vocab.rb')

def serialize_obj(obj)
  case obj
  when NilClass, Numeric, TrueClass, FalseClass
    obj
  when String
    obj.dup.force_encoding('UTF-8').scrub('?')
  when Symbol
    obj.to_s
  when Array
    obj.map { |v| serialize_obj(v) }
  when Hash
    result = {}
    obj.each { |k, v| result[k.to_s] = serialize_obj(v) }
    result
  when Table
    {
      '__type' => 'Table',
      'dim'    => obj.size,
      'xsize'  => obj.xsize,
      'ysize'  => obj.ysize,
      'zsize'  => obj.zsize,
      'data'   => obj.data
    }
  when Color
    {
      'red'   => obj.red,
      'green' => obj.green,
      'blue'  => obj.blue,
      'alpha' => obj.alpha
    }
  when Tone
    {
      'red'   => obj.red,
      'green' => obj.green,
      'blue'  => obj.blue,
      'gray'  => obj.gray
    }
  else
    h = {}
    obj.instance_variables.each do |ivar|
      key = ivar.to_s.sub(/^@/, '')
      h[key] = serialize_obj(obj.instance_variable_get(ivar))
    end
    h
  end
end

def parse_class_vxaos(cls)
  return nil unless cls
  note = cls.note.to_s
  lines = note.lines.map(&:strip).reject(&:empty?)
  parsed = {
    'maleSprites'   => [],
    'femaleSprites' => [],
    'maleFaces'     => [],
    'femaleFaces'   => []
  }
  lines.each do |line|
    k, val = line.split('=', 2)
    next unless val
    entries = val.split(',').map do |part|
      name, idx = part.strip.split('/')
      { 'name' => name.to_s.strip, 'index' => idx.to_i }
    end
    case k.strip
    when 'MaleSprites'   then parsed['maleSprites'] = entries
    when 'FemaleSprites' then parsed['femaleSprites'] = entries
    when 'MaleFaces'     then parsed['maleFaces'] = entries
    when 'FemaleFaces'   then parsed['femaleFaces'] = entries
    end
  end
  # Fallback to positional lines like Note.read_graphics if no explicit keys matched
  if parsed['maleSprites'].empty? && !lines.empty?
    raw = Note.read_graphics(note) rescue []
    parsed['maleSprites']   = (raw[0] || []).map { |a| { 'name' => a[0], 'index' => a[1].to_i } }
    parsed['femaleSprites'] = (raw[1] || []).map { |a| { 'name' => a[0], 'index' => a[1].to_i } }
    parsed['maleFaces']     = (raw[2] || []).map { |a| { 'name' => a[0], 'index' => a[1].to_i } }
    parsed['femaleFaces']   = (raw[3] || []).map { |a| { 'name' => a[0], 'index' => a[1].to_i } }
  end
  parsed
end

def parse_equip_vxaos(item, is_armor)
  return nil unless item
  note = item.note.to_s
  pd_name, pd_index = Note.read_paperdoll(note)
  ani_match = note[/AniIndex=(.*)/, 1]
  etype_override = is_armor ? Note.read_number('Type', note) : 0
  two_handed = !is_armor && item.features.any? { |f| f.code == 54 && f.data_id == 1 }
  {
    'etypeId'        => etype_override > 0 ? etype_override : item.etype_id,
    'level'          => Note.read_number('Level', note),
    'paperdollName'  => pd_name.to_s.empty? ? nil : pd_name.to_s.strip,
    'paperdollIndex' => pd_index.to_i,
    'vip'            => Note.read_boolean('VIP', note),
    'soulbound'      => Note.read_boolean('Soulbound', note),
    'sex'            => (is_armor && note.include?('Sex=')) ? Note.read_number('Sex', note) : 2,
    'aniIndex'       => ani_match ? ani_match.strip.to_i : nil,
    'twoHanded'      => two_handed
  }
end

def parse_usable_vxaos(item)
  return nil unless item
  note = item.note.to_s
  ani_match = note[/AniIndex=(.*)/, 1]
  {
    'range'     => Note.read_number('Range', note),
    'aoe'       => Note.read_number('AOE', note),
    'level'     => Note.read_number('Level', note),
    'soulbound' => Note.read_boolean('Soulbound', note),
    'aniIndex'  => ani_match ? ani_match.strip.to_i : nil
  }
end

def parse_enemy_vxaos(enemy)
  return nil unless enemy
  note = enemy.note.to_s
  ani_match = note[/AniIndex=(.*)/, 1]
  {
    'boss'       => Note.read_boolean('Boss', note),
    'sight'      => Note.read_number('Sight', note),
    'reviveTime' => Note.read_number('ReviveTime', note),
    'switchId'   => Note.read_number('SwitchID', note),
    'variableId' => Note.read_number('VariableID', note),
    'escape'     => Note.read_boolean('Escape', note),
    'aniIndex'   => ani_match ? ani_match.strip.to_i : nil
  }
end

def parse_event_vxaos(event)
  name = event.name.to_s
  info = {
    'displayName' => name.start_with?('$') ? name[1..-1] : nil,
    'notGlobal'   => (name == 'notupdate' || name == 'notglobal'),
    'pagesMeta'   => []
  }
  event.pages.each do |page|
    enemy_id = 0
    freq = 3
    region = 1
    quest_ids = []
    page.list.each do |cmd|
      if cmd.code == 108 || cmd.code == 408
        txt = cmd.parameters[0].to_s
        enemy_id = $1.to_i if txt =~ /Enemy=(\d+)/i
        freq     = $1.to_i if txt =~ /Frequency=(\d+)/i
        region   = $1.to_i if txt =~ /Region=(\d+)/i
      elsif cmd.code == 401
        txt = cmd.parameters[0].to_s
        quest_ids << $1.to_i if txt =~ /QT(\d+):/
      elsif cmd.code == 355 || cmd.code == 655
        txt = cmd.parameters[0].to_s
        quest_ids << $1.to_i if txt =~ /start_quest\((\d+)\)/
      end
    end
    info['pagesMeta'] << {
      'isEnemy'   => enemy_id > 0,
      'enemyId'   => enemy_id,
      'frequency' => freq,
      'region'    => region,
      'questIds'  => quest_ids.uniq
    }
  end
  info
end

FileUtils.mkdir_p(OUT_DATA)
FileUtils.mkdir_p(OUT_ASSETS)

puts "=== Extracting .rvdata2 Database & Maps ==="

db_files = %w[
  Actors Classes Skills Items Weapons Armors Enemies
  States Animations Tilesets CommonEvents System MapInfos Troops
]

db_files.each do |base|
  path = File.join(DATA_DIR, "#{base}.rvdata2")
  next unless File.exist?(path)
  raw = File.open(path, 'rb') { |f| Marshal.load(f) }
  serialized = serialize_obj(raw)

  case base
  when 'Classes'
    raw.each_with_index { |c, i| serialized[i]['vxaos'] = parse_class_vxaos(c) if c }
  when 'Weapons'
    raw.each_with_index { |w, i| serialized[i]['vxaos'] = parse_equip_vxaos(w, false) if w }
  when 'Armors'
    raw.each_with_index { |a, i| serialized[i]['vxaos'] = parse_equip_vxaos(a, true) if a }
  when 'Items', 'Skills'
    raw.each_with_index { |u, i| serialized[i]['vxaos'] = parse_usable_vxaos(u) if u }
  when 'Enemies'
    raw.each_with_index { |e, i| serialized[i]['vxaos'] = parse_enemy_vxaos(e) if e }
  end

  File.write(File.join(OUT_DATA, "#{base}.json"), JSON.generate(serialized), mode: 'wb')
  puts "  -> #{base}.json"
end

Dir.glob(File.join(DATA_DIR, 'Map[0-9][0-9][0-9].rvdata2')).sort.each do |map_path|
  base = File.basename(map_path, '.rvdata2')
  raw_map = File.open(map_path, 'rb') { |f| Marshal.load(f) }
  serialized = serialize_obj(raw_map)
  serialized['vxaos'] = {
    'pvp' => Note.read_boolean('PvP', raw_map.note.to_s)
  }
  raw_map.events.each do |ev_id, ev|
    serialized['events'][ev_id.to_s]['vxaos'] = parse_event_vxaos(ev)
  end
  File.write(File.join(OUT_DATA, "#{base}.json"), JSON.generate(serialized), mode: 'wb')
  puts "  -> #{base}.json (#{raw_map.width}x#{raw_map.height}, #{raw_map.events.size} events)"
end

puts "=== Exporting Enums, Configs, Quests & Vocab ==="

enums_hash = {}
Enums.constants.each do |mod_name|
  mod = Enums.const_get(mod_name)
  next unless mod.is_a?(Module)
  sub = {}
  mod.constants.each { |c| sub[c.to_s] = mod.const_get(c) }
  enums_hash[mod_name.to_s] = sub
end
File.write(File.join(OUT_DATA, 'Enums.json'), JSON.pretty_generate(enums_hash), mode: 'wb')

configs_hash = {}
Configs.constants.each do |c|
  configs_hash[c.to_s] = serialize_obj(Configs.const_get(c))
end
File.write(File.join(OUT_DATA, 'Configs.json'), JSON.pretty_generate(configs_hash), mode: 'wb')

quests_list = serialize_obj(Quests::DATA)
File.write(File.join(OUT_DATA, 'Quests.json'), JSON.pretty_generate(quests_list), mode: 'wb')

vocab_hash = {}
Vocab.constants.each do |c|
  vocab_hash[c.to_s] = serialize_obj(Vocab.const_get(c))
end
File.write(File.join(OUT_DATA, 'Vocab.json'), JSON.pretty_generate(vocab_hash), mode: 'wb')

puts "=== Syncing Graphics & Audio Assets ==="
gfx_src = File.join(CLIENT_DIR, 'Graphics')
gfx_dst = File.join(OUT_ASSETS, 'graphics')
FileUtils.mkdir_p(gfx_dst)
FileUtils.cp_r(Dir.glob(File.join(gfx_src, '*')), gfx_dst) if Dir.exist?(gfx_src)

aud_src = File.join(CLIENT_DIR, 'Audio')
aud_dst = File.join(OUT_ASSETS, 'audio')
FileUtils.mkdir_p(aud_dst)
FileUtils.cp_r(Dir.glob(File.join(aud_src, '*')), aud_dst) if Dir.exist?(aud_src)

manifest = { 'graphics' => {}, 'audio' => {} }
Dir.glob(File.join(gfx_dst, '*')).select { |f| File.directory?(f) }.each do |dir|
  cat = File.basename(dir)
  manifest['graphics'][cat] = Dir.glob(File.join(dir, '**', '*')).select { |f| File.file?(f) }.map do |f|
    f.sub("#{gfx_dst}/", '').sub("#{gfx_dst}\\", '').tr('\\', '/')
  end.sort
end
Dir.glob(File.join(aud_dst, '*')).select { |f| File.directory?(f) }.each do |dir|
  cat = File.basename(dir)
  manifest['audio'][cat] = Dir.glob(File.join(dir, '**', '*')).select { |f| File.file?(f) }.map do |f|
    f.sub("#{aud_dst}/", '').sub("#{aud_dst}\\", '').tr('\\', '/')
  end.sort
end
File.write(File.join(OUT_ASSETS, 'manifest.json'), JSON.pretty_generate(manifest), mode: 'wb')

puts "=== Data & Asset Extraction Completed Successfully! ==="
