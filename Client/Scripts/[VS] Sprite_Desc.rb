#==============================================================================
# ** Sprite_Desc
#------------------------------------------------------------------------------
#  Esta classe lida com a exibição das informações de itens
#  e habilidades em formato de tooltip flutuante.
#------------------------------------------------------------------------------
#  Autor: Valentine / Atualizado por Assistente
#==============================================================================

class Sprite_Desc < Sprite2
  
  def initialize
    super
    @dummy_bitmap = Bitmap.new(256, 32)
    self.visible = false
    @current_y = 0
  end
  
  def line_height
    20
  end
  
  def normalize_string(str)
    str.gsub(/[áÁàÀâÂãÃäÄåÅ]/, "a")
       .gsub(/[éÉèÈêÊëË]/, "e")
       .gsub(/[íÍìÌîÎïÏ]/, "i")
       .gsub(/[óÓòÒôÔõÕöÖøØ]/, "o")
       .gsub(/[úÚùÙûÛüÜ]/, "u")
       .gsub(/[çÇ]/, "c")
  end

  def read_note_value(note, key)
    return nil unless note
    note[/#{key}\s*=\s*(.*)/i, 1]
  end

  def read_note_boolean(note, key)
    val = read_note_value(note, key)
    val ? val.strip.downcase == "true" : false
  end

  def get_note_rarity(item)
    return nil unless item.respond_to?(:note) && item.note
    if item.note =~ /Raridade\s*=\s*(comum|inusual|raro|epico|épico|lendario|lendario)/i
      val = $1.strip
      val = normalize_string(val).downcase
      case val
      when "comum" then "Comum"
      when "inusual" then "Inusual"
      when "raro" then "Raro"
      when "epico" then "Epico"
      when "lendario" then "Lendario"
      else nil
      end
    else
      nil
    end
  end

  def rarity_color(rarity)
    case rarity
    when nil, "Comum"
      Color.new(255, 255, 255)
    when "Inusual"
      Color.new(80, 170, 255)
    when "Raro"
      Color.new(190, 100, 255)
    when "Epico"
      Color.new(255, 80, 80)
    when "Lendario"
      Color.new(255, 215, 0)
    else
      Color.new(255, 255, 255)
    end
  end

  def get_subtype(item)
    if item.respond_to?(:note) && item.note
      val = read_note_value(item.note, "Subtipo")
      return val.strip if val && !val.strip.empty?
    end
    if item.is_a?(RPG::Item)
      return item.key_item? ? "Item Chave" : "Item Usável"
    elsif item.is_a?(RPG::Weapon)
      return "Arma"
    elsif item.is_a?(RPG::Armor)
      return "Armadura"
    elsif item.is_a?(RPG::Skill)
      return "Habilidade"
    end
    "Item"
  end

  def get_req_level(item)
    if item.respond_to?(:note) && item.note
      lvl_val = read_note_value(item.note, "Level")
      return lvl_val.to_i if lvl_val && !lvl_val.strip.empty?
    end
    if item.respond_to?(:level) && item.level && item.level > 0
      return item.level
    end
    0
  end

  def is_soulbound?(item)
    if item.respond_to?(:soulbound?) && item.soulbound?
      return true
    end
    if item.respond_to?(:soulbound) && item.soulbound
      return true
    end
    if item.respond_to?(:note) && item.note
      return read_note_boolean(item.note, "Soulbound")
    end
    false
  end

  def get_required_class(item)
    if item.respond_to?(:note) && item.note
      val = read_note_value(item.note, "ClassID")
      return val.to_i if val && !val.strip.empty?
    end
    nil
  end

  def wrap_text(text, max_width)
    return [] if text.nil? || text.to_s.strip.empty?
    lines = []
    raw_lines = text.to_s.gsub("\r\n", "\n").split("\n", -1)
    raw_lines.each do |raw_line|
      raw_line = raw_line.strip
      if raw_line.empty?
        lines << ""
        next
      end
      words = raw_line.split(" ")
      current_line = ""
      words.each do |word|
        test_line = current_line.empty? ? word : "#{current_line} #{word}"
        if @dummy_bitmap.text_size(test_line).width > max_width
          lines << current_line unless current_line.empty?
          current_line = word
        else
          current_line = test_line
        end
      end
      lines << current_line unless current_line.empty?
    end
    lines
  end

  def refresh(item)
    @item = item
    return unless @item
    total_height = calculate_total_height
    self.bitmap.dispose if self.bitmap && !self.bitmap.disposed?
    self.bitmap = Bitmap.new(256, total_height)
    self.bitmap.fill_rect(0, 0, 256, total_height, Color.new(10, 10, 15, 230))
    border_col = Color.new(100, 100, 120, 200)
    self.bitmap.fill_rect(0, 0, 256, 1, border_col)
    self.bitmap.fill_rect(0, total_height - 1, 256, 1, border_col)
    self.bitmap.fill_rect(0, 0, 1, total_height, border_col)
    self.bitmap.fill_rect(255, 0, 1, total_height, border_col)
    @current_y = 4
    draw_header
    draw_description
    draw_level
    draw_type
    draw_skill_details
    draw_parameters
    draw_comparison
    draw_price
    draw_soulbound
    draw_class_req
    px = Mouse.x + 12
    px = Graphics.width - 256 if px + 256 > Graphics.width
    px = 0 if px < 0
    py = Mouse.y + 12
    py = Graphics.height - total_height if py + total_height > Graphics.height
    py = 0 if py < 0
    self.x = px
    self.y = py
    self.visible = true
  end

  def calculate_total_height
    has_desc = @item && @item.description && !@item.description.strip.empty?
    req_level = get_req_level(@item)
    has_level = req_level > 0
    is_skill = @item.is_a?(RPG::Skill)
    has_params = get_param_text_check(@item)
    has_two_handed = @item.is_a?(RPG::Weapon) && two_handed_weapon?
    has_comp = !!get_comparison_lines_check(@item)
    has_price = get_price_text(@item)
    has_soulbound = is_soulbound?(@item)
    
    h = 4
    h += 28
    h += 8
    if has_desc
      desc_lines = wrap_text(@item.description, 244)
      h += desc_lines.size * line_height
      h += 8
    else
      h += 8
    end
    h += 8
    h += line_height if has_level
    h += line_height if is_skill
    h += line_height if has_params
    h += line_height if has_two_handed
    if has_comp
      comp_lines = get_comparison_lines_check(@item)
      h += comp_lines.size * line_height
    end
    h += line_height if has_price
    h += line_height if has_soulbound
    h += 8
    [h, 120].max
  end

  def get_param_text_check(item)
    return false unless item.is_a?(RPG::Weapon) || item.is_a?(RPG::Armor)
    params = item.params
    return false unless params
    if item.is_a?(RPG::Weapon)
      return [2, 3, 4, 5, 6, 7, 8, 9].any? { |i| params[i] && params[i] != 0 }
    elsif item.is_a?(RPG::Armor)
      return [3, 5, 6, 7, 0, 1].any? { |i| params[i] && params[i] != 0 }
    end
    false
  end

  def get_comparison_lines_check(item)
    return nil unless $game_actors && $game_actors[1]
    return nil if $windows && $windows[:equip] && $windows[:equip].in_area?
    lines = []
    if item.is_a?(RPG::Weapon)
      equipped = $game_actors[1].weapons[0]
      return nil unless equipped
      (0...8).each { |pid| lines << [pid, item.params[pid] - equipped.params[pid]] if item.params[pid] != equipped.params[pid] }
    elsif item.is_a?(RPG::Armor)
      equipped = $game_actors[1].equips[item.etype_id]
      return nil unless equipped
      (0...8).each { |pid| lines << [pid, item.params[pid] - equipped.params[pid]] if item.params[pid] != equipped.params[pid] }
    end
    lines.empty? ? nil : lines
  end

  def draw_header
    if @item.icon_index && @item.icon_index > 0
      iconset = Cache.system("Iconset")
      rect = Rect.new(@item.icon_index % 16 * 24, @item.icon_index / 16 * 24, 24, 24)
      self.bitmap.blt(4, @current_y, iconset, rect)
    end
    rarity = get_note_rarity(@item)
    self.bitmap.font.color = rarity_color(rarity)
    self.bitmap.draw_text(32, @current_y + 2, 220, 24, @item.name, 0)
    @current_y += 32
    self.bitmap.fill_rect(6, @current_y + 2, 244, 1, Color.new(128, 128, 140, 150))
    @current_y += 6
  end

  def draw_description
    if @item && @item.description && !@item.description.strip.empty?
      desc_lines = wrap_text(@item.description, 244)
      self.bitmap.font.color = Color.new(220, 220, 220)
      desc_lines.each do |dline|
        self.bitmap.draw_text(6, @current_y, 244, line_height, dline, 0)
        @current_y += line_height
      end
      self.bitmap.fill_rect(6, @current_y + 2, 244, 1, Color.new(128, 128, 140, 150))
      @current_y += 6
    else
      self.bitmap.fill_rect(6, @current_y + 2, 244, 1, Color.new(128, 128, 140, 150))
      @current_y += 6
    end
  end

  def draw_level
    req_level = get_req_level(@item)
    if req_level > 0
      has_req = $game_actors[1] && $game_actors[1].level && $game_actors[1].level >= req_level
      self.bitmap.font.color = has_req ? (Color.new(255, 255, 255)) : Color.new(255, 80, 80)
      self.bitmap.draw_text(6, @current_y, 244, line_height, "#{Vocab::level}: #{req_level}", 0)
      @current_y += line_height
      self.bitmap.fill_rect(6, @current_y + 2, 244, 1, Color.new(128, 128, 140, 150))
      @current_y += 6
    end
  end

  def draw_type
    subtype = get_subtype(@item)
    self.bitmap.font.color = Color.new(180, 220, 255)
    self.bitmap.draw_text(6, @current_y, 244, line_height, subtype, 0)
    @current_y += line_height
  end

  def draw_skill_details
    return unless @item.is_a?(RPG::Skill)
    lines = []
    if @item.respond_to?(:damage) && @item.damage
      dmg = @item.damage.eval($game_actors[1], Game_Battler.new, $game_variables).abs rescue 0
      lines << "Dano Base: #{dmg}" if dmg && dmg > 0
    end
    costs = []
    costs << "MP: #{@item.mp_cost}" if @item.respond_to?(:mp_cost) && @item.mp_cost && @item.mp_cost > 0
    costs << "TP: #{@item.tp_cost}" if @item.respond_to?(:tp_cost) && @item.tp_cost && @item.tp_cost > 0
    lines << "Custo: #{costs.join(", ")}" if costs.any?
    if @item.respond_to?(:cooldown) && @item.cooldown && @item.cooldown > 0
      lines << "Cooldown: #{@item.cooldown}s"
    end
    if lines.any?
      self.bitmap.font.color = Color.new(255, 230, 150)
      lines.each do |sline|
        self.bitmap.draw_text(6, @current_y, 244, line_height, sline, 0)
        @current_y += line_height
      end
    end
  end

  def draw_parameters
    if @item.is_a?(RPG::Weapon)
      param_names = ["HP", "MP", "ATK", "DEF", "MAT", "MDF", "SKI", "LUK"]
      params = @item.params
      return unless params
      all_positive = [2, 3, 4, 5].all? { |i| !params[i] || params[i] >= 0 }
      all_bonuses = [6, 7, 8, 9].all? { |i| !params[i] || params[i] > 0 }
      if all_positive && all_bonuses
        col1 = []
        col2 = []
        [2, 3, 4, 5].each { |i| val = params[i]; col1 << "#{param_names[i-2]}: #{val > 0 ? '+' : ''}#{val}" if val && val != 0 }
        [6, 7, 8, 9].each { |i| val = params[i]; col2 << "#{param_names[i-2]}: #{val > 0 ? '+' : ''}#{val}" if val && val != 0 }
        if col1.any? || col2.any?
          self.bitmap.font.color = Color.new(150, 255, 150)
          self.bitmap.draw_text(6, @current_y, 244, line_height, (col1 + [""] + col2).join("  ").strip, 0)
          @current_y += line_height
        end
      else
        neg = []
        pos = []
        [2, 3, 4, 5].each do |i|
          val = params[i]
          next unless val && val != 0
          if val < 0
            neg << "#{param_names[i-2]}: #{val}"
          else
            pos << "#{param_names[i-2]}: #{val}"
          end
        end
        [6, 7, 8, 9].each do |i|
          val = params[i]
          next unless val && val != 0
          if val < 0
            neg << "#{param_names[i-2]}: #{val}"
          else
            pos << "#{param_names[i-2]}: #{val}"
          end
        end
        if neg.any?
          self.bitmap.font.color = Color.new(255, 150, 150)
          self.bitmap.draw_text(6, @current_y, 244, line_height, neg.join(", "), 0)
          @current_y += line_height
        end
        if pos.any?
          self.bitmap.font.color = Color.new(150, 255, 150)
          self.bitmap.draw_text(6, @current_y, 244, line_height, pos.join(", "), 0)
          @current_y += line_height
        end
      end
      if two_handed_weapon?
        self.bitmap.font.color = Color.new(255, 180, 100)
        self.bitmap.draw_text(6, @current_y, 244, line_height, Vocab::TwoHanded, 0)
        @current_y += line_height
      end
    elsif @item.is_a?(RPG::Armor)
      param_names = ["DEF", "MAT", "MDF", "AGI", "HP", "MP"]
      params = @item.params
      return unless params
      col1 = []
      col2 = []
      [3, 5, 6].each_with_index do |id, i|
        val = params[id]
        next unless val && val != 0
        col1 << "#{param_names[i]}: #{val > 0 ? '+' : ''}#{val}"
      end
      [7, 0, 1].each_with_index do |id, i|
        val = params[id]
        next unless val && val != 0
        col2 << "#{param_names[i+3]}: #{val > 0 ? '+' : ''}#{val}"
      end
      if col1.any? || col2.any?
        self.bitmap.font.color = Color.new(150, 255, 150)
        self.bitmap.draw_text(6, @current_y, 244, line_height, (col1 + [""] + col2).join("  ").strip, 0)
        @current_y += line_height
      end
    end
  end

  def two_handed_weapon?
    return false unless @item.respond_to?(:features)
    @item.features.any? { |f| f.code == 54 && f.data_id == 1 }
  end

  def draw_comparison
    return unless $game_actors && $game_actors[1]
    return if $windows && $windows[:equip] && $windows[:equip].in_area?
    param_names = ["HP", "MP", "ATK", "DEF", "MAT", "MDF", "AGI", "LUK"]
    lines = []
    if @item.is_a?(RPG::Weapon)
      equipped = $game_actors[1].weapons[0]
      return unless equipped
      (0...8).each do |pid|
        diff = @item.params[pid] - equipped.params[pid]
        next unless diff != 0
        lines << [pid, diff]
      end
    elsif @item.is_a?(RPG::Armor)
      equipped = $game_actors[1].equips[@item.etype_id]
      return nil unless equipped
      (0...8).each do |pid|
        diff = @item.params[pid] - equipped.params[pid]
        next unless diff != 0
        lines << [pid, diff]
      end
    end
    return if lines.empty?
    self.bitmap.font.color = Color.new(255, 255, 100)
    self.bitmap.draw_text(6, @current_y, 244, line_height, "Comparação:", 0)
    @current_y += line_height
    self.bitmap.fill_rect(6, @current_y + 2, 244, 1, Color.new(128, 128, 140, 150))
    @current_y += 6
    sorted_lines = lines.sort_by { |pid, diff| [diff < 0 ? 0 : 1, -diff.abs] }
    sorted_lines.each do |pid, diff|
      prefix = diff > 0 ? '+' : ''
      self.bitmap.draw_text(6, @current_y, 244, line_height, "#{param_names[pid]}: #{prefix}#{diff.abs}", 0)
      @current_y += line_height
    end
  end

  def draw_price
    price_text = get_price_text(@item)
    return unless price_text
    self.bitmap.font.color = Color.new(255, 255, 120)
    self.bitmap.draw_text(6, @current_y, 244, line_height, price_text, 0)
    @current_y += line_height
  end

  def draw_soulbound
    return unless is_soulbound?(@item)
    self.bitmap.font.color = Color.new(100, 200, 255)
    self.bitmap.draw_text(6, @current_y, 244, line_height, "Soulbound", 0)
    @current_y += line_height
  end

  def draw_class_req
    class_id = get_required_class(@item)
    return if class_id.nil? || class_id <= 0
    if $game_classes && $game_classes[class_id]
      class_name = $game_classes[class_id].name
      self.bitmap.font.color = Color.new(200, 180, 255)
      self.bitmap.draw_text(6, @current_y, 244, line_height, "Classe: #{class_name}", 0)
      @current_y += line_height
    end
  end

  def get_price_text(item)
    return nil unless item.respond_to?(:price) && item.price
    return nil unless $windows && $windows[:shop] && $windows[:shop].visible
    if $windows[:shop].in_area?
      p = $windows[:shop].price[item] rescue item.price
      return "Preço: $#{format_number(p)}"
    elsif ($windows[:item] && $windows[:item].in_area?) || ($windows[:equip] && $windows[:equip].in_area?)
      return "Venda: $#{format_number(item.price / 2)}"
    end
    nil
  end

  def format_number(n)
    n.to_s.reverse.gsub(/(\d{3})(?=\d)/, "\\1.").reverse
  end

end