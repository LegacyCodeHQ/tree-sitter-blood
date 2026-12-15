package tree_sitter_blood_test

import (
	"testing"

	tree_sitter_blood "github.com/LegacyCodeHQ/tree-sitter-blood/tree-sitter-blood/bindings/go"
	tree_sitter "github.com/tree-sitter/go-tree-sitter"
)

func TestCanParse(t *testing.T) {
	parser := tree_sitter.NewParser()
	defer parser.Close()

	language := tree_sitter.NewLanguage(tree_sitter_blood.Language())
	if err := parser.SetLanguage(language); err != nil {
		t.Fatalf("Error loading Blood grammar: %v", err)
	}

	tree := parser.Parse([]byte(""), nil)
	defer tree.Close()
	if tree.RootNode().HasError() {
		t.Errorf("Unexpected parse error: %s", tree.RootNode().ToSexp())
	}
}
