import { useState, useMemo } from "react";
import "./App.css";

const MAX_HISTORY = 5;

function App() {
  const [inputValue, setInputValue] = useState("");
  const [ingredientTags, setIngredientTags] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [matchInfo, setMatchInfo] = useState({});
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [showFavorites, setShowFavorites] = useState(false);
  const [selectedRecipe, setSelectedRecipe] = useState(null);
  const [activePill, setActivePill] = useState("");
  const [favorites, setFavorites] = useState(
    JSON.parse(localStorage.getItem("favorites")) || []
  );
  const [searchHistory, setSearchHistory] = useState(
    JSON.parse(localStorage.getItem("searchHistory")) || []
  );

  // ── FILTER STATE ──
  const [activeCuisine, setActiveCuisine] = useState("All");
  const [activeCategory, setActiveCategory] = useState("All");

  // ── DERIVED: available filter options from current results ──
  const cuisines = useMemo(() => {
    const areas = recipes
      .map((r) => r.strArea)
      .filter(Boolean)
      .filter((v, i, a) => a.indexOf(v) === i)
      .sort();
    return ["All", ...areas];
  }, [recipes]);

  const categories = useMemo(() => {
    const cats = recipes
      .map((r) => r.strCategory)
      .filter(Boolean)
      .filter((v, i, a) => a.indexOf(v) === i)
      .sort();
    return ["All", ...cats];
  }, [recipes]);

  // ── FILTERED RECIPES ──
  const filteredRecipes = useMemo(() => {
    return recipes.filter((r) => {
      const cuisineMatch = activeCuisine === "All" || r.strArea === activeCuisine;
      const categoryMatch = activeCategory === "All" || r.strCategory === activeCategory;
      return cuisineMatch && categoryMatch;
    });
  }, [recipes, activeCuisine, activeCategory]);

  const saveToHistory = (tags) => {
    if (tags.length === 0) return;
    const entry = tags.slice().sort().join(",");
    const filtered = searchHistory.filter(
      (h) => h.slice().sort().join(",") !== entry
    );
    const updated = [tags, ...filtered].slice(0, MAX_HISTORY);
    setSearchHistory(updated);
    localStorage.setItem("searchHistory", JSON.stringify(updated));
  };

  const clearHistory = () => {
    setSearchHistory([]);
    localStorage.removeItem("searchHistory");
  };

  const addTag = (value) => {
    const trimmed = value.trim().toLowerCase();
    if (!trimmed) return;
    if (ingredientTags.includes(trimmed)) {
      showToast("Already added!");
      setInputValue("");
      return;
    }
    setIngredientTags((prev) => [...prev, trimmed]);
    setInputValue("");
    setActivePill("");
  };

  const removeTag = (tag) => {
    setIngredientTags((prev) => prev.filter((t) => t !== tag));
  };

  const clearAll = () => {
    setIngredientTags([]);
    setInputValue("");
    setRecipes([]);
    setMatchInfo({});
    setActivePill("");
    setActiveCuisine("All");
    setActiveCategory("All");
  };

  const searchRecipes = async (tagsOverride) => {
    const tags = tagsOverride ?? ingredientTags;
    const allTags = inputValue.trim()
      ? [...new Set([...tags, inputValue.trim().toLowerCase()])]
      : tags;

    if (allTags.length === 0) return;

    if (inputValue.trim()) {
      setIngredientTags(allTags);
      setInputValue("");
    }

    // Reset filters on new search
    setActiveCuisine("All");
    setActiveCategory("All");
    setLoading(true);
    setShowFavorites(false);
    saveToHistory(allTags);

    try {
      const results = await Promise.all(
        allTags.map((ing) =>
          fetch(`https://www.themealdb.com/api/json/v1/1/filter.php?i=${ing}`)
            .then((r) => r.json())
            .then((d) => d.meals || [])
            .catch(() => [])
        )
      );

      const countMap = {};
      const mealMap = {};

      results.forEach((meals) => {
        meals.forEach((meal) => {
          countMap[meal.idMeal] = (countMap[meal.idMeal] || 0) + 1;
          mealMap[meal.idMeal] = meal;
        });
      });

      const sorted = Object.values(mealMap).sort(
        (a, b) => countMap[b.idMeal] - countMap[a.idMeal]
      );

      // Fetch full details for all results to get strArea + strCategory
      // Do it in batches of 10 to avoid hammering the API
      const details = await Promise.all(
        sorted.map((meal) =>
          fetch(`https://www.themealdb.com/api/json/v1/1/lookup.php?i=${meal.idMeal}`)
            .then((r) => r.json())
            .then((d) => d.meals?.[0] || meal)
            .catch(() => meal)
        )
      );

      setRecipes(details);
      setMatchInfo(countMap);
    } catch (error) {
      console.log(error);
      setRecipes([]);
    }

    setLoading(false);
  };

  const rerunHistory = (tags) => {
    setIngredientTags(tags);
    setInputValue("");
    setActivePill("");
    searchRecipes(tags);
  };

  const getRecipeDetails = async (id) => {
    // Already have full details from search, find in recipes array
    const found = recipes.find((r) => r.idMeal === id);
    if (found && found.strInstructions) {
      setSelectedRecipe(found);
      return;
    }
    try {
      const response = await fetch(
        `https://www.themealdb.com/api/json/v1/1/lookup.php?i=${id}`
      );
      const data = await response.json();
      setSelectedRecipe(data.meals[0]);
    } catch (error) {
      console.log(error);
    }
  };

  const getRandomRecipe = async () => {
    try {
      const response = await fetch(
        "https://www.themealdb.com/api/json/v1/1/random.php"
      );
      const data = await response.json();
      setSelectedRecipe(data.meals[0]);
    } catch (error) {
      console.log(error);
    }
  };

  const addToFavorites = (recipe) => {
    const alreadyExists = favorites.some((fav) => fav.idMeal === recipe.idMeal);
    if (alreadyExists) {
      showToast("Already in your collection!");
      return;
    }
    const updatedFavorites = [...favorites, recipe];
    setFavorites(updatedFavorites);
    localStorage.setItem("favorites", JSON.stringify(updatedFavorites));
    showToast("Added to your collection!");
  };

  const removeFavorite = (id) => {
    const updatedFavorites = favorites.filter((recipe) => recipe.idMeal !== id);
    setFavorites(updatedFavorites);
    localStorage.setItem("favorites", JSON.stringify(updatedFavorites));
    showToast("Removed from collection.");
  };

  const showToast = (msg) => {
    setMessage(msg);
    setTimeout(() => setMessage(""), 2500);
  };

  const isFavorited = (id) => favorites.some((fav) => fav.idMeal === id);

  const getIngredients = (recipe) => {
    const ingredients = [];
    for (let i = 1; i <= 20; i++) {
      const ing = recipe[`strIngredient${i}`];
      const measure = recipe[`strMeasure${i}`];
      if (ing && ing.trim()) {
        ingredients.push({ name: ing.trim(), measure: measure?.trim() || "" });
      }
    }
    return ingredients;
  };

  const quickIngredients = ["Eggs", "Cheese", "Chicken", "Tomato", "Pasta", "Salmon"];
  const displayRecipes = showFavorites ? favorites : filteredRecipes;
  const totalTags = ingredientTags.length;
  const exactMatches = filteredRecipes.filter((r) => matchInfo[r.idMeal] === totalTags).length;
  const showHistory = searchHistory.length > 0 && recipes.length === 0 && !loading && !showFavorites;
  const hasFilters = cuisines.length > 2 || categories.length > 2;
  const isFiltered = activeCuisine !== "All" || activeCategory !== "All";

  return (
    <div className="app">
      {/* NAVBAR */}
      <nav className="navbar">
        <div className="nav-brand">
          <span className="nav-icon">🍳</span>
          <span className="nav-title">FridgeFinder</span>
        </div>
        <button
          className={`nav-fav-btn ${showFavorites ? "active" : ""}`}
          onClick={() => setShowFavorites(!showFavorites)}
        >
          <span>♥</span>
          <span>Saved</span>
          {favorites.length > 0 && (
            <span className="fav-badge">{favorites.length}</span>
          )}
        </button>
      </nav>

      {/* HERO */}
      {!showFavorites && recipes.length === 0 && !loading && (
        <section className="hero">
          <div className="hero-eyebrow">What's in your fridge?</div>
          <h1 className="hero-title">
            Turn ingredients into<br />
            <span className="hero-accent">incredible meals</span>
          </h1>
          <p className="hero-sub">
            Add multiple ingredients and find recipes that use what you already have.
          </p>
        </section>
      )}

      {/* SEARCH */}
      <div className={`search-wrapper ${recipes.length > 0 || showFavorites || loading ? "search-compact" : ""}`}>
        <div className="search-bar tag-input-bar">
          <span className="search-icon">🔍</span>
          <div className="tags-row">
            {ingredientTags.map((tag) => (
              <span key={tag} className="input-tag">
                {tag}
                <button className="input-tag-remove" onClick={() => removeTag(tag)}>×</button>
              </span>
            ))}
            <input
              type="text"
              placeholder={ingredientTags.length === 0 ? "Type ingredient, press Enter or comma…" : "Add more…"}
              value={inputValue}
              onChange={(e) => {
                const val = e.target.value;
                if (val.endsWith(",")) {
                  addTag(val.slice(0, -1));
                } else {
                  setInputValue(val);
                  setActivePill("");
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  if (inputValue.trim()) addTag(inputValue);
                  else searchRecipes();
                }
                if (e.key === "Backspace" && inputValue === "" && ingredientTags.length > 0) {
                  removeTag(ingredientTags[ingredientTags.length - 1]);
                }
              }}
            />
          </div>
          <button
            className="btn-search"
            onClick={() => searchRecipes()}
            disabled={loading || (ingredientTags.length === 0 && !inputValue.trim())}
          >
            {loading ? <span className="spinner" /> : "Search"}
          </button>
        </div>

        {ingredientTags.length > 0 && (
          <button className="btn-clear-all" onClick={clearAll}>
            ✕ Clear all
          </button>
        )}

        <div className="search-actions">
          <button className="btn-surprise" onClick={() => { setActivePill(""); getRandomRecipe(); }}>
            🎲 Surprise Me
          </button>
          <div className="quick-pills">
            {quickIngredients.map((item) => (
              <button
                key={item}
                className={`pill ${activePill === item ? "active" : ""} ${ingredientTags.includes(item.toLowerCase()) ? "added" : ""}`}
                onClick={() => {
                  setActivePill(item);
                  const itemLower = item.toLowerCase();
                  if (!ingredientTags.includes(itemLower)) {
                    const newTags = [...ingredientTags, itemLower];
                    setIngredientTags(newTags);
                    searchRecipes(newTags);
                  }
                }}
              >
                {ingredientTags.includes(item.toLowerCase()) ? `✓ ${item}` : item}
              </button>
            ))}
          </div>
        </div>

        {/* SEARCH HISTORY */}
        {showHistory && (
          <div className="history-section">
            <div className="history-header">
              <span className="history-label">🕐 Recent searches</span>
              <button className="history-clear" onClick={clearHistory}>Clear</button>
            </div>
            <div className="history-list">
              {searchHistory.map((tags, i) => (
                <button key={i} className="history-item" onClick={() => rerunHistory(tags)}>
                  <span className="history-tags">
                    {tags.map((tag, j) => (
                      <span key={j} className="history-tag">{tag}</span>
                    ))}
                  </span>
                  <span className="history-arrow">→</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── FILTERS ── */}
      {!showFavorites && recipes.length > 0 && !loading && hasFilters && (
        <div className="filters-wrapper">
          <div className="filters-bar">

            {/* Cuisine filter */}
            {cuisines.length > 2 && (
              <div className="filter-group">
                <span className="filter-label">🌍 Cuisine</span>
                <div className="filter-pills">
                  {cuisines.map((c) => (
                    <button
                      key={c}
                      className={`filter-pill ${activeCuisine === c ? "active" : ""}`}
                      onClick={() => setActiveCuisine(c)}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Category filter */}
            {categories.length > 2 && (
              <div className="filter-group">
                <span className="filter-label">🍽 Category</span>
                <div className="filter-pills">
                  {categories.map((c) => (
                    <button
                      key={c}
                      className={`filter-pill ${activeCategory === c ? "active" : ""}`}
                      onClick={() => setActiveCategory(c)}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Reset filters */}
            {isFiltered && (
              <button
                className="filter-reset"
                onClick={() => { setActiveCuisine("All"); setActiveCategory("All"); }}
              >
                ✕ Reset filters
              </button>
            )}
          </div>
        </div>
      )}

      {/* RESULTS HEADER */}
      {!showFavorites && recipes.length > 0 && !loading && (
        <div className="results-header">
          <h2 className="results-title">
            {totalTags > 1 ? (
              <>
                <span className="accent">{exactMatches} exact</span>
                {" "}+ {filteredRecipes.length - exactMatches} partial matches
                {isFiltered && <span className="filter-active-note"> (filtered)</span>}
              </>
            ) : (
              <>
                {filteredRecipes.length} recipes
                {isFiltered && <span className="filter-active-note"> (filtered)</span>}
                {" "}with <span className="accent">{ingredientTags[0]}</span>
              </>
            )}
          </h2>
          {totalTags > 1 && exactMatches === 0 && (
            <p className="results-sub-note">No recipes use all ingredients — showing closest matches first.</p>
          )}
        </div>
      )}

      {showFavorites && (
        <div className="results-header">
          <h2 className="results-title">
            Your saved recipes
            {favorites.length === 0 && <span className="results-sub"> — none yet!</span>}
          </h2>
        </div>
      )}

      {/* EMPTY STATE */}
      {!showFavorites && filteredRecipes.length === 0 && recipes.length > 0 && !loading && (
        <div className="empty-state">
          <div className="empty-icon">🔍</div>
          <p>No recipes match your filters. <button className="link-btn" onClick={() => { setActiveCuisine("All"); setActiveCategory("All"); }}>Clear filters</button></p>
        </div>
      )}

      {!showFavorites && recipes.length === 0 && ingredientTags.length > 0 && !loading && (
        <div className="empty-state">
          <div className="empty-icon">😔</div>
          <p>No recipes found for <strong>{ingredientTags.join(", ")}</strong>. Try different ingredients!</p>
        </div>
      )}

      {/* SKELETON LOADING */}
      {loading && (
        <div className="recipes-grid">
          {Array.from({ length: 8 }).map((_, i) => (
            <div className="skeleton-card" key={i}>
              <div className="skeleton-img" />
              <div className="skeleton-body">
                <div className="skeleton-line long" />
                <div className="skeleton-line short" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* RECIPE GRID */}
      {!loading && displayRecipes.length > 0 && (
        <div className="recipes-grid">
          {displayRecipes.map((recipe) => {
            const matched = matchInfo[recipe.idMeal] || 0;
            const isExact = totalTags > 1 && matched === totalTags;
            const isPartial = totalTags > 1 && matched < totalTags;
            return (
              <div
                className={`recipe-card ${isExact ? "exact-match" : ""}`}
                key={recipe.idMeal}
                onClick={() =>
                  showFavorites ? setSelectedRecipe(recipe) : getRecipeDetails(recipe.idMeal)
                }
              >
                <div className="card-img-wrap">
                  <img src={recipe.strMealThumb} alt={recipe.strMeal} />
                  <div className="card-overlay"><span>View Recipe →</span></div>
                  {isExact && <span className="match-badge exact">✓ All ingredients</span>}
                  {isPartial && <span className="match-badge partial">{matched}/{totalTags} ingredients</span>}
                </div>
                <div className="card-body">
                  <h3 className="card-title">{recipe.strMeal}</h3>
                  <div className="card-meta">
                    {recipe.strArea && <span className="card-tag">{recipe.strArea}</span>}
                    {recipe.strCategory && <span className="card-tag">{recipe.strCategory}</span>}
                  </div>
                  {showFavorites && (
                    <button
                      className="btn-remove"
                      onClick={(e) => { e.stopPropagation(); removeFavorite(recipe.idMeal); }}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL */}
      {selectedRecipe && (
        <div className="modal-backdrop" onClick={() => setSelectedRecipe(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setSelectedRecipe(null)}>✕</button>
            <div className="modal-hero">
              <img src={selectedRecipe.strMealThumb} alt={selectedRecipe.strMeal} />
              <div className="modal-hero-gradient" />
              <div className="modal-hero-title">
                <h2>{selectedRecipe.strMeal}</h2>
                <div className="modal-tags">
                  {selectedRecipe.strCategory && <span className="tag">{selectedRecipe.strCategory}</span>}
                  {selectedRecipe.strArea && <span className="tag">{selectedRecipe.strArea}</span>}
                </div>
              </div>
            </div>
            <div className="modal-body">
              <div className="modal-actions">
                <button
                  className={`btn-fav ${isFavorited(selectedRecipe.idMeal) ? "favorited" : ""}`}
                  onClick={() => addToFavorites(selectedRecipe)}
                >
                  {isFavorited(selectedRecipe.idMeal) ? "♥ Saved" : "♡ Save Recipe"}
                </button>
                {selectedRecipe.strYoutube && (
                  <a className="btn-video" href={selectedRecipe.strYoutube} target="_blank" rel="noreferrer">
                    ▶ Watch Video
                  </a>
                )}
              </div>
              {getIngredients(selectedRecipe).length > 0 && (
                <div className="ingredients-section">
                  <h3>Ingredients</h3>
                  <ul className="ingredients-list">
                    {getIngredients(selectedRecipe).map((ing, i) => (
                      <li key={i} className="ingredient-item">
                        <span className="ing-name">{ing.name}</span>
                        {ing.measure && <span className="ing-measure">{ing.measure}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="instructions">
                <h3>Instructions</h3>
                <p>{selectedRecipe.strInstructions}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {message && <div className="toast">{message}</div>}
    </div>
  );
}

export default App;
